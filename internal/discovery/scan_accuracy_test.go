package discovery

import (
	"context"
	"crypto"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/rsa"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"math/big"
	"net"
	"sync/atomic"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"golang.org/x/crypto/ssh"
)

func certFor(t *testing.T, name string, key crypto.Signer) tls.Certificate {
	t.Helper()
	tmpl := &x509.Certificate{
		SerialNumber: big.NewInt(1), Subject: pkix.Name{CommonName: name}, DNSNames: []string{name},
		NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().Add(24 * time.Hour),
	}
	der, err := x509.CreateCertificate(rand.Reader, tmpl, tmpl, key.Public(), key)
	require.NoError(t, err)
	return tls.Certificate{Certificate: [][]byte{der}, PrivateKey: key}
}

func rsaKey(t *testing.T, bits int) *rsa.PrivateKey {
	t.Helper()
	k, err := rsa.GenerateKey(rand.Reader, bits)
	require.NoError(t, err)
	return k
}

func ecKey(t *testing.T) *ecdsa.PrivateKey {
	t.Helper()
	k, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	require.NoError(t, err)
	return k
}

func tlsTarget(t *testing.T, host string, cfg *tls.Config) Target {
	t.Helper()
	ln, err := tls.Listen("tcp", "127.0.0.1:0", cfg)
	require.NoError(t, err)
	t.Cleanup(func() { _ = ln.Close() })
	go func() {
		for {
			c, err := ln.Accept()
			if err != nil {
				return
			}
			go func() {
				_ = c.(*tls.Conn).Handshake()
				_ = c.Close()
			}()
		}
	}()
	return Target{Host: host, Port: ln.Addr().(*net.TCPAddr).Port, Protocol: "tls"}
}

func findingTypes(fs []Finding) map[string]Finding {
	out := map[string]Finding{}
	for _, f := range fs {
		out[f.FindingType+"/"+f.Algorithm] = f
	}
	return out
}

func scanTLS(t *testing.T, target Target) map[string]Finding {
	t.Helper()
	s := &TLSScanner{policy: loopbackTestPolicy(), hasOwnPolicy: true}
	fs, err := s.Scan(context.Background(), target)
	require.NoError(t, err)
	return findingTypes(fs)
}

// A shared host picks its certificate from the requested name, so the scanner
// has to send it or it reports somebody else's certificate.
func TestTLSScanner_SendsServerName(t *testing.T) {
	right, wrong := certFor(t, "localhost", ecKey(t)), certFor(t, "other.test", rsaKey(t, 2048))
	got := scanTLS(t, tlsTarget(t, "localhost", &tls.Config{
		GetCertificate: func(h *tls.ClientHelloInfo) (*tls.Certificate, error) {
			if h.ServerName == "localhost" {
				return &right, nil
			}
			return &wrong, nil
		},
	}))
	assert.Contains(t, got, "TLS_CERT_ALGORITHM/ECDSA")
	assert.NotContains(t, got, "RSA_2048_SUBOPTIMAL/RSA")
}

// A server that prefers TLS 1.3 but still accepts old versions and ciphers is weak.
func TestTLSScanner_FindsLegacySupportBehindModernDefault(t *testing.T) {
	got := scanTLS(t, tlsTarget(t, "127.0.0.1", &tls.Config{
		Certificates: []tls.Certificate{certFor(t, "a.test", rsaKey(t, 2048))},
		MinVersion:   tls.VersionTLS10,
		CipherSuites: []uint16{tls.TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256, tls.TLS_ECDHE_RSA_WITH_AES_128_CBC_SHA, tls.TLS_RSA_WITH_3DES_EDE_CBC_SHA},
	}))
	assert.Contains(t, got, "WEAK_TLS_VERSION/TLS 1.0")
	assert.Contains(t, got, "WEAK_TLS_VERSION/TLS 1.1")
	assert.Contains(t, got, "WEAK_CIPHER_3DES/3DES")
	assert.NotContains(t, got, "WEAK_CIPHER_RC4/RC4")
}

func TestTLSScanner_ModernServerHasNoLegacyFindings(t *testing.T) {
	got := scanTLS(t, tlsTarget(t, "127.0.0.1", &tls.Config{
		Certificates: []tls.Certificate{certFor(t, "a.test", rsaKey(t, 3072))}, MinVersion: tls.VersionTLS12,
	}))
	require.Len(t, got, 1)
	assert.Equal(t, 3072, got["TLS_CERT_ALGORITHM/RSA"].KeyLength)
}

func TestTLSScanner_ECDSACertificateOnTLS12(t *testing.T) {
	got := scanTLS(t, tlsTarget(t, "127.0.0.1", &tls.Config{
		Certificates: []tls.Certificate{certFor(t, "a.test", ecKey(t))}, MaxVersion: tls.VersionTLS12,
	}))
	assert.Contains(t, got, "TLS_CERT_ALGORITHM/ECDSA")
	assert.NotContains(t, got, "WEAK_TLS_VERSION/TLS 1.0")
}

func sshTarget(t *testing.T, key crypto.Signer, kex []string, authTries *atomic.Int32) Target {
	t.Helper()
	signer, err := ssh.NewSignerFromSigner(key)
	require.NoError(t, err)
	cfg := &ssh.ServerConfig{PasswordCallback: func(ssh.ConnMetadata, []byte) (*ssh.Permissions, error) {
		authTries.Add(1)
		return nil, nil
	}}
	cfg.KeyExchanges = kex
	cfg.AddHostKey(signer)
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	require.NoError(t, err)
	t.Cleanup(func() { _ = ln.Close() })
	go func() {
		for {
			c, err := ln.Accept()
			if err != nil {
				return
			}
			go func() {
				_, _, _, _ = ssh.NewServerConn(c, cfg)
				_ = c.Close()
			}()
		}
	}()
	return Target{Host: "127.0.0.1", Port: ln.Addr().(*net.TCPAddr).Port, Protocol: "ssh"}
}

func TestSSHScanner_ReportsWeakKexAndKeySizeWithoutLoggingIn(t *testing.T) {
	var tries atomic.Int32
	target := sshTarget(t, rsaKey(t, 2048), []string{"diffie-hellman-group1-sha1", "curve25519-sha256"}, &tries)
	s := &SSHScanner{policy: loopbackTestPolicy(), hasOwnPolicy: true}
	fs, err := s.Scan(context.Background(), target)
	require.NoError(t, err)
	got := findingTypes(fs)
	assert.Contains(t, got, "WEAK_SSH_KEX/diffie-hellman-group1-sha1")
	assert.NotContains(t, got, "WEAK_SSH_KEX/diffie-hellman-group14-sha1")
	assert.Equal(t, 2048, got["RSA_HOST_KEY/RSA"].KeyLength)
	assert.Zero(t, tries.Load(), "a scan must not try to sign in")
}

func TestSSHScanner_StrongServerIsClean(t *testing.T) {
	var tries atomic.Int32
	target := sshTarget(t, ecKey(t), []string{"curve25519-sha256"}, &tries)
	s := &SSHScanner{policy: loopbackTestPolicy(), hasOwnPolicy: true}
	fs, err := s.Scan(context.Background(), target)
	require.NoError(t, err)
	assert.Empty(t, fs)
}

// Something that is not SSH must be an error, not a clean result.
func TestSSHScanner_NotSSHIsAnError(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	require.NoError(t, err)
	defer func() { _ = ln.Close() }()
	go func() {
		for {
			c, err := ln.Accept()
			if err != nil {
				return
			}
			_, _ = c.Write([]byte("HTTP/1.1 400 Bad Request\r\n\r\n"))
			_ = c.Close()
		}
	}()
	s := &SSHScanner{policy: loopbackTestPolicy(), hasOwnPolicy: true}
	fs, err := s.Scan(context.Background(), Target{Host: "127.0.0.1", Port: ln.Addr().(*net.TCPAddr).Port})
	assert.Error(t, err)
	assert.Empty(t, fs)
}

func TestBuildTargetsBareHostUsesTLSPort(t *testing.T) {
	for _, scanType := range []string{"host", "ip", "server", "cbom", "quick"} {
		for _, tg := range buildTargets("192.0.2.10", scanType) {
			if tg.Protocol == "tls" {
				assert.Equal(t, 443, tg.Port, scanType)
			}
		}
	}
	for target, port := range map[string]int{
		"example.com:8443": 8443, "https://example.com:80": 80, "example.com:80": 80, "http://example.com": 443,
	} {
		for _, tg := range buildTargets(target, "host") {
			if tg.Protocol == "tls" {
				assert.Equal(t, port, tg.Port, target)
			}
		}
	}
}
