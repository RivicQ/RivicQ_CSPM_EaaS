package discovery

import (
	"context"
	"crypto/rsa"
	"errors"
	"fmt"
	"net"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"golang.org/x/crypto/ssh"
)

// SSHScanner scans SSH endpoints for cryptographic weaknesses
// SSHScanner probes SSH service configuration and key exchange strength.
type SSHScanner struct {
	policy       TargetPolicy
	hasOwnPolicy bool
}

func (s *SSHScanner) effectivePolicy() TargetPolicy {
	if s.hasOwnPolicy {
		return s.policy
	}
	return PolicyFromEnv()
}

// errHostKeySeen stops a probe once the server has proved its host key. The
// scanner has what it needs by then and must never go on to authentication.
var errHostKeySeen = errors.New("host key recorded")

// probe runs one key exchange with the given algorithms and returns the host
// key, or an error when the server does not accept them.
func (s *SSHScanner) probe(ctx context.Context, addr string, kex, hostKeys []string) (ssh.PublicKey, error) {
	// Enforce the policy at connect time rather than trusting the check made
	// before the scan was queued: DNS may have been rebound in between.
	conn, err := s.effectivePolicy().DialContext(ctx, "tcp", addr)
	if err != nil {
		return nil, fmt.Errorf("dial %s: %w", addr, err)
	}
	defer func() { _ = conn.Close() }()
	_ = conn.SetDeadline(time.Now().Add(dialTimeout))

	var hostKey ssh.PublicKey
	_, _, _, err = ssh.NewClientConn(conn, addr, &ssh.ClientConfig{
		User: "scanner",
		HostKeyCallback: func(_ string, _ net.Addr, key ssh.PublicKey) error {
			hostKey = key
			return errHostKeySeen
		},
		HostKeyAlgorithms: hostKeys,
		Config:            ssh.Config{KeyExchanges: kex},
	})
	if hostKey == nil {
		return nil, fmt.Errorf("ssh handshake %s: %w", addr, err)
	}
	return hostKey, nil
}

// Scan reads the host keys and weak key exchanges an SSH server accepts. It
// never attempts to sign in.
func (s *SSHScanner) Scan(ctx context.Context, target Target) ([]Finding, error) {
	now := time.Now()
	addr := net.JoinHostPort(target.Host, strconv.Itoa(target.Port))

	supported, insecure := ssh.SupportedAlgorithms(), ssh.InsecureAlgorithms()
	allKex := slices.Concat(supported.KeyExchanges, insecure.KeyExchanges)
	allKeys := slices.Concat(supported.HostKeys, insecure.HostKeys)

	key, err := s.probe(ctx, addr, allKex, allKeys)
	if err != nil {
		return nil, err
	}
	findings := s.checkHostKey(target, key.Type(), sshKeyBits(key), now)

	// The first probe only shows the preferred host key. Ask for the others.
	for _, algos := range [][]string{
		{ssh.KeyAlgoRSASHA512, ssh.KeyAlgoRSASHA256, ssh.KeyAlgoRSA},
		{"ssh-dss"}, // DSA
	} {
		if slices.Contains(algos, key.Type()) {
			continue
		}
		if other, err := s.probe(ctx, addr, allKex, algos); err == nil {
			findings = append(findings, s.checkHostKey(target, other.Type(), sshKeyBits(other), now)...)
		}
	}

	for _, kex := range []string{ssh.InsecureKeyExchangeDH1SHA1, ssh.InsecureKeyExchangeDH14SHA1} {
		if _, err := s.probe(ctx, addr, []string{kex}, allKeys); err == nil {
			findings = append(findings, s.weakKEXFinding(target, kex, now))
		}
	}
	return findings, nil
}

// sshKeyBits returns the RSA modulus size, or 0 for other key types.
func sshKeyBits(key ssh.PublicKey) int {
	if ck, ok := key.(ssh.CryptoPublicKey); ok {
		if pub, ok := ck.CryptoPublicKey().(*rsa.PublicKey); ok {
			return pub.N.BitLen()
		}
	}
	return 0
}

func (s *SSHScanner) checkHostKey(target Target, hostKeyAlgo string, bits int, now time.Time) []Finding {
	var findings []Finding

	switch {
	case hostKeyAlgo == "ssh-dss":
		findings = append(findings, Finding{
			ID:          uuid.New().String(),
			TargetID:    target.ID,
			TargetLabel: target.Label,
			Host:        target.Host,
			Port:        target.Port,
			Protocol:    "ssh",
			FindingType: "WEAK_HOST_KEY_DSA",
			Title:       "DSA Host Key Detected",
			Description: "DSA (Digital Signature Algorithm) is limited to 1024-bit keys and is considered cryptographically weak. It is deprecated in OpenSSH.",
			Evidence:    fmt.Sprintf("SSH host key algorithm: %s", hostKeyAlgo),
			Severity:    SeverityCritical,
			Algorithm:   "DSA",
			KeyLength:   1024,
			Remediation: "Replace DSA host keys with Ed25519 or ECDSA P-256. Add 'HostKeyAlgorithms -ssh-dss' to sshd_config.",
			BSIRef:      "BSI TR-02102-4, Section 3.4",
			DORARef:     "DORA Art. 9(2)",
			EIDASRef:    "eIDAS 2.0 ETSI TS 119 312",
			QuantumSafe: false,
			ScannedAt:   now,
		})
	case strings.HasPrefix(hostKeyAlgo, "ssh-rsa"):
		severity, evidence := SeverityMedium, "SSH host key algorithm: "+hostKeyAlgo
		if bits > 0 {
			evidence += fmt.Sprintf(" (%d bits)", bits)
			switch {
			case bits < 2048:
				severity = SeverityCritical
			case bits >= 3072:
				severity = SeverityInfo
			}
		}
		findings = append(findings, Finding{
			ID:          uuid.New().String(),
			TargetID:    target.ID,
			TargetLabel: target.Label,
			Host:        target.Host,
			Port:        target.Port,
			Protocol:    "ssh",
			FindingType: "RSA_HOST_KEY",
			Title:       "RSA Host Key (Upgrade to Ed25519 Recommended)",
			Description: "RSA host keys are acceptable if ≥3072 bits, but Ed25519 is preferred for better performance and security.",
			Evidence:    evidence,
			Severity:    severity,
			Algorithm:   "RSA",
			KeyLength:   bits,
			Remediation: "Prefer Ed25519 host keys: run 'ssh-keygen -t ed25519 -f /etc/ssh/ssh_host_ed25519_key'.",
			BSIRef:      "BSI TR-02102-4, Section 3.4",
			DORARef:     "DORA Art. 9(2)",
			QuantumSafe: false,
			ScannedAt:   now,
		})
	}

	return findings
}

func (s *SSHScanner) weakKEXFinding(target Target, kex string, now time.Time) Finding {
	severity := SeverityHigh
	title := fmt.Sprintf("Weak SSH KEX Algorithm: %s", kex)
	desc := fmt.Sprintf("SSH key exchange algorithm '%s' is deprecated and considered weak.", kex)

	if kex == "diffie-hellman-group1-sha1" {
		severity = SeverityCritical
		title = "CRITICAL: 1024-bit DH (Oakley Group 2) KEX Detected"
		desc = "diffie-hellman-group1-sha1 uses 1024-bit Diffie-Hellman (Oakley Group 2) with SHA-1, which is within reach of well-funded attackers (Logjam)."
	}

	return Finding{
		ID:          uuid.New().String(),
		TargetID:    target.ID,
		TargetLabel: target.Label,
		Host:        target.Host,
		Port:        target.Port,
		Protocol:    "ssh",
		FindingType: "WEAK_SSH_KEX",
		Title:       title,
		Description: desc,
		Evidence:    fmt.Sprintf("SSH KEX algorithm offered: %s", kex),
		Severity:    severity,
		Algorithm:   kex,
		Remediation: "Remove weak KEX algorithms from sshd_config. Use curve25519-sha256 or diffie-hellman-group16-sha512.",
		BSIRef:      "BSI TR-02102-4, Section 3.2",
		DORARef:     "DORA Art. 9(2)",
		EIDASRef:    "eIDAS 2.0 ETSI TS 119 312",
		QuantumSafe: false,
		ScannedAt:   now,
	}
}
