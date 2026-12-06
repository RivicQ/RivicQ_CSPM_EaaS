package authn

import (
	"errors"
	"strings"

	"golang.org/x/crypto/bcrypt"
)

const (
	// MinPasswordLength is the floor for workspace passwords.
	MinPasswordLength = 12
	// MaxPasswordLength bounds bcrypt input (bcrypt truncates at 72 bytes).
	MaxPasswordLength = 72
)

// commonPasswords is a small deny list of the passwords that dominate
// credential-stuffing lists. It is a floor, not a breach-list service.
var commonPasswords = map[string]bool{
	"password": true, "password1": true, "password123": true, "passw0rd": true,
	"12345678": true, "123456789": true, "1234567890": true, "qwerty123": true,
	"letmein": true, "welcome1": true, "administrator": true, "changeme": true,
	"demopass123": true, "rivicq123": true,
}

// knownDevBootstrapPasswords are values that have appeared in this repository's
// examples, demos, CI smoke jobs, or launch scripts. They are published and must
// never protect a real deployment, even if they happen to satisfy the password
// policy. The list is deliberately exact-match: policy checks remain separate.
var knownDevBootstrapPasswords = map[string]bool{
	"change-me":                            true,
	"change-me-to-a-random-64-char-string": true,
	"admin":                                true,
	"password":                             true,
	"rivicq":                               true,
	"dev":                                  true,
	"demopass123!":                         true,
	"rivicq-bootstrap-changeme-2026!":      true,
	"local-dev-only-not-for-production":    true,
	"ci-only-bootstrap-p4ss!":              true,
	"poc-bootstrap-passphrase-42!":         true,
	"rivicq-lab-2026!":                     true,
}

// knownDevBootstrapPasswordVariants preserves the published casing for bcrypt
// checks. Hash comparison is case-sensitive even though configuration
// rejection is case-insensitive.
var knownDevBootstrapPasswordVariants = []string{
	"change-me",
	"change-me-to-a-random-64-char-string",
	"admin",
	"password",
	"rivicq",
	"dev",
	"DemoPass123!",
	"Rivicq-Bootstrap-ChangeMe-2026!",
	"local-dev-only-not-for-production",
	"Ci-Only-Bootstrap-P4ss!",
	"Poc-Bootstrap-Passphrase-42!",
	"RivicQ-Lab-2026!",
}

// KnownDevBootstrapPassword reports whether password is a published development
// or demo value. Comparison is case-insensitive after trimming.
func KnownDevBootstrapPassword(password string) bool {
	return knownDevBootstrapPasswords[strings.ToLower(strings.TrimSpace(password))]
}

// knownDevBootstrapEmails are non-routable bootstrap addresses that shipped in
// repository examples. A pilot must use an address the operator actually owns.
var knownDevBootstrapEmails = map[string]bool{
	"admin@rivicq.local": true,
	"demo@rivicq.local":  true,
}

// ValidateBootstrapIdentity enforces the non-test bootstrap contract: an
// explicit, routable operator-supplied email and a policy-compliant password
// that has not been published in source control.
func ValidateBootstrapIdentity(email, password string) error {
	email = normalizeEmail(email)
	if email == "" {
		return errors.New("AUTH_BOOTSTRAP_EMAIL is required")
	}
	if !strings.Contains(email, "@") {
		return errors.New("AUTH_BOOTSTRAP_EMAIL must be a valid email address")
	}
	if knownDevBootstrapEmails[email] {
		return errors.New("AUTH_BOOTSTRAP_EMAIL is a published development default")
	}
	if strings.TrimSpace(password) == "" {
		return errors.New("AUTH_BOOTSTRAP_PASSWORD is required")
	}
	if KnownDevBootstrapPassword(password) {
		return errors.New("AUTH_BOOTSTRAP_PASSWORD is a published development default")
	}
	return ValidatePasswordFor(password, email, "")
}

// HashPassword returns a bcrypt hash of the password.
func HashPassword(password string) (string, error) {
	b, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	return string(b), err
}

// CheckPassword reports whether password matches the bcrypt hash.
func CheckPassword(password, hash string) bool {
	return bcrypt.CompareHashAndPassword([]byte(hash), []byte(password)) == nil
}

// ValidatePassword enforces the password policy without identity context.
func ValidatePassword(password string) error {
	return ValidatePasswordFor(password, "", "")
}

// ValidatePasswordFor enforces the password policy with identity context so a
// password cannot be assembled from the account's own email or organisation.
func ValidatePasswordFor(password, email, organisation string) error {
	if len(password) < MinPasswordLength {
		return errors.New("password must be at least 12 characters")
	}
	if len(password) > MaxPasswordLength {
		return errors.New("password must be at most 72 bytes")
	}
	if strings.TrimSpace(password) != password || password == "" {
		return errors.New("password must not begin or end with whitespace")
	}
	if commonPasswords[strings.ToLower(password)] {
		return errors.New("password is too common; choose a unique passphrase")
	}

	var lower, upper, digit, symbol bool
	for _, r := range password {
		switch {
		case r >= 'a' && r <= 'z':
			lower = true
		case r >= 'A' && r <= 'Z':
			upper = true
		case r >= '0' && r <= '9':
			digit = true
		default:
			symbol = true
		}
	}
	classes := 0
	for _, ok := range []bool{lower, upper, digit, symbol} {
		if ok {
			classes++
		}
	}
	if classes < 3 {
		return errors.New("password must mix at least three of: lowercase, uppercase, digits, symbols")
	}

	squash := func(in string) string {
		var b strings.Builder
		for _, r := range strings.ToLower(in) {
			if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
				b.WriteRune(r)
			}
		}
		return b.String()
	}
	squashed := squash(password)
	if email != "" {
		if local, _, found := strings.Cut(normalizeEmail(email), "@"); found {
			if local = squash(local); len(local) >= 4 && strings.Contains(squashed, local) {
				return errors.New("password must not contain your email address")
			}
		}
	}
	if org := squash(organisation); len(org) >= 4 && strings.Contains(squashed, org) {
		return errors.New("password must not contain your organization name")
	}
	return nil
}
