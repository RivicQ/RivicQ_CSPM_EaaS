package connectors

import (
	"context"
	"encoding/base64"
	"errors"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"
)

func TestEncryptDecryptRoundTripAndAADBinding(t *testing.T) {
	key := make([]byte, 32)
	for i := range key {
		key[i] = byte(i + 1)
	}
	ct, err := EncryptSecret([]byte(`{"client_secret":"vcs_test"}`), key, CredentialAAD("tenant-a", "conn-1"))
	if err != nil {
		t.Fatalf("encrypt: %v", err)
	}
	plain, err := DecryptSecret(ct, key, CredentialAAD("tenant-a", "conn-1"))
	if err != nil || string(plain) != `{"client_secret":"vcs_test"}` {
		t.Fatalf("decrypt = %q, %v", plain, err)
	}
	if _, err := DecryptSecret(ct, key, CredentialAAD("tenant-b", "conn-1")); !errors.Is(err, ErrCredentialDecrypt) {
		t.Fatalf("ciphertext decrypted under a different tenant AAD")
	}
	if ct2, _ := EncryptSecret([]byte("x"), key, "aad"); ct2 == ct {
		t.Fatalf("encryption is deterministic")
	}
}

func TestEncryptionKeyFromEnvFormats(t *testing.T) {
	raw := []byte("0123456789abcdef0123456789abcdef")
	for name, value := range map[string]string{
		"base64": base64.StdEncoding.EncodeToString(raw),
		"hex":    "3031323334353637383961626364656630313233343536373839616263646566",
		"raw":    string(raw),
	} {
		got, err := parseEncryptionKey(value)
		if err != nil || len(got) != 32 {
			t.Fatalf("%s key: len=%d err=%v", name, len(got), err)
		}
	}
	t.Setenv(EnvEncryptionKey, base64.StdEncoding.EncodeToString(raw))
	if got, err := EncryptionKeyFromEnv(); err != nil || len(got) != 32 {
		t.Fatalf("env key: len=%d err=%v", len(got), err)
	}
	t.Setenv(EnvEncryptionKey, "")
	if _, err := EncryptionKeyFromEnv(); !errors.Is(err, ErrEncryptionKeyUnavailable) {
		t.Fatalf("expected unavailable error, got %v", err)
	}
	t.Setenv(EnvEncryptionKey, "too-short")
	if _, err := EncryptionKeyFromEnv(); err == nil {
		t.Fatalf("accepted a short key")
	}
}

func TestRetryHonoursRetryAfterOn429(t *testing.T) {
	var calls int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		n := atomic.AddInt32(&calls, 1)
		if n < 3 {
			w.Header().Set("Retry-After", "0")
			w.WriteHeader(http.StatusTooManyRequests)
			return
		}
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"ok":true}`))
	}))
	defer srv.Close()

	policy := RetryPolicy{MaxAttempts: 3, BaseDelay: time.Millisecond, MaxDelay: 5 * time.Millisecond}
	status, body, _, attempts, err := DoJSONRequest(context.Background(), srv.Client(), nil, policy, func(ctx context.Context) (*http.Request, error) {
		return http.NewRequestWithContext(ctx, http.MethodGet, srv.URL, nil)
	}, 1024)
	if err != nil {
		t.Fatalf("request failed: %v", err)
	}
	if status != 200 || attempts != 3 || string(body) != `{"ok":true}` {
		t.Fatalf("status=%d attempts=%d body=%s", status, attempts, body)
	}
}

func TestRetryDoesNotRetry4xx(t *testing.T) {
	var calls int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&calls, 1)
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = w.Write([]byte(`{"message":"bad token"}`))
	}))
	defer srv.Close()

	policy := RetryPolicy{MaxAttempts: 4, BaseDelay: time.Millisecond, MaxDelay: time.Millisecond}
	status, _, _, attempts, err := DoJSONRequest(context.Background(), srv.Client(), nil, policy, func(ctx context.Context) (*http.Request, error) {
		return http.NewRequestWithContext(ctx, http.MethodGet, srv.URL, nil)
	}, 1024)
	var httpErr *HTTPError
	if !errors.As(err, &httpErr) {
		t.Fatalf("expected HTTPError, got %v", err)
	}
	if status != 401 || attempts != 1 || atomic.LoadInt32(&calls) != 1 {
		t.Fatalf("4xx was retried: status=%d attempts=%d calls=%d", status, attempts, calls)
	}
}

func TestRateLimiterPacesRequests(t *testing.T) {
	l := NewRateLimiter(600, 1) // 100ms interval
	start := time.Now()
	for i := 0; i < 3; i++ {
		if err := l.Wait(context.Background()); err != nil {
			t.Fatalf("wait: %v", err)
		}
	}
	if elapsed := time.Since(start); elapsed < 150*time.Millisecond {
		t.Fatalf("limiter did not pace requests, elapsed=%v", elapsed)
	}
}

func TestCatalogNeverMarksPlannedProviderImplemented(t *testing.T) {
	for _, p := range Catalog() {
		if p.ID == "" || p.Name == "" || p.Status == "" {
			t.Fatalf("incomplete catalog entry: %+v", p)
		}
		if Implemented(p.ID) && p.Status != StatusImplemented {
			t.Fatalf("%s reports implemented but status=%s", p.ID, p.Status)
		}
	}
	if !Implemented("vanta") || !Implemented("ibm_key_protect") || !Implemented("ibm_qradar") {
		t.Fatalf("expected vanta, ibm_key_protect and ibm_qradar to be implemented")
	}
	if Implemented("ibm_guardium_cklm") || Implemented("jira") {
		t.Fatalf("planned providers must not report implemented")
	}
}
