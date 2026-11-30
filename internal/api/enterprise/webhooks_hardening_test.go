package enterprise

import (
	"encoding/base64"
	"strings"
	"testing"
)

func TestValidateWebhookURLBlocksSSRFTargets(t *testing.T) {
	blocked := []string{
		"http://127.0.0.1/hook",
		"http://localhost/hook",
		"http://169.254.169.254/latest/meta-data",
		"https://metadata.google.internal/hook",
		"file:///etc/passwd",
		"https://user:pass@example.com/hook",
	}
	for _, raw := range blocked {
		if _, err := validateWebhookURL(raw); err == nil {
			t.Errorf("expected %q to be rejected", raw)
		}
	}
}

func TestValidateWebhookURLAcceptsPublicHTTPS(t *testing.T) {
	got, err := validateWebhookURL("https://93.184.216.34/hook")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got != "https://93.184.216.34/hook" {
		t.Fatalf("unexpected normalized URL %q", got)
	}
}

func TestValidateWebhookEventsNormalizesAndDeduplicates(t *testing.T) {
	events, err := validateWebhookEvents([]string{" Scan.Completed ", "scan.completed", "finding.critical"})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(events) != 2 || events[0] != "scan.completed" || events[1] != "finding.critical" {
		t.Fatalf("unexpected events: %#v", events)
	}
	if _, err := validateWebhookEvents([]string{"bad event"}); err == nil {
		t.Fatal("expected event with a space to be rejected")
	}
}

func TestWebhookSecretEncryptionRoundTrip(t *testing.T) {
	key := base64.StdEncoding.EncodeToString([]byte("0123456789abcdef0123456789abcdef"))
	t.Setenv("RIVICQ_WEBHOOK_ENCRYPTION_KEY", key)
	stored, err := sealWebhookSecret("whsec_plaintext")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(stored, webhookSecretPrefix) || strings.Contains(stored, "plaintext") {
		t.Fatalf("secret was not encrypted: %q", stored)
	}
	plain, err := openWebhookSecret(stored)
	if err != nil {
		t.Fatal(err)
	}
	if plain != "whsec_plaintext" {
		t.Fatalf("unexpected decrypted secret %q", plain)
	}
	if _, err := openWebhookSecret(stored + "x"); err == nil {
		t.Fatal("expected tampered ciphertext to fail")
	}
}

func TestWebhookSecretEncryptionRequiredInProduction(t *testing.T) {
	t.Setenv("RIVICQ_ENV", "production")
	t.Setenv("RIVICQ_WEBHOOK_ENCRYPTION_KEY", "")
	if _, err := sealWebhookSecret("whsec_plaintext"); err == nil {
		t.Fatal("expected production without a key to fail")
	}
}

func TestNewWebhookSecretUsesRandomPrefix(t *testing.T) {
	first, err := newWebhookSecret()
	if err != nil {
		t.Fatal(err)
	}
	second, err := newWebhookSecret()
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(first, "whsec_") || len(first) < 48 {
		t.Fatalf("unexpected secret format: %q", first)
	}
	if first == second {
		t.Fatal("expected distinct webhook secrets")
	}
}
