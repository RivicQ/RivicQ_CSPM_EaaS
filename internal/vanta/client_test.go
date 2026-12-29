package vanta

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/rivic-q/cryptobom-saas/internal/connectors"
)

func testClient(t *testing.T, handler http.HandlerFunc) (*Client, *httptest.Server) {
	t.Helper()
	srv := httptest.NewServer(handler)
	t.Cleanup(srv.Close)
	c, err := NewClient(Config{
		BaseURL:                 srv.URL,
		ClientID:                "vci_test",
		ClientSecret:            "vcs_test",
		HTTPClient:              srv.Client(),
		Retry:                   connectors.RetryPolicy{MaxAttempts: 3, BaseDelay: time.Millisecond, MaxDelay: 5 * time.Millisecond},
		APIRateLimitPerMinute:   60000,
		OAuthRateLimitPerMinute: 60000,
	})
	if err != nil {
		t.Fatalf("new client: %v", err)
	}
	return c, srv
}

func TestPrivateTokenIsMintedOnceAndUsedForPut(t *testing.T) {
	var tokenCalls, putCalls int32
	var mu sync.Mutex
	var lastPutAuth, lastPutBody, lastTokenBody string
	c, _ := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/oauth/token":
			atomic.AddInt32(&tokenCalls, 1)
			mu.Lock()
			lastTokenBody = string(body)
			mu.Unlock()
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"access_token":"vat_token","expires_in":3600,"token_type":"Bearer"}`))
		case r.Method == http.MethodPut && r.URL.Path == "/v1/resources/security_task":
			atomic.AddInt32(&putCalls, 1)
			mu.Lock()
			lastPutAuth = r.Header.Get("Authorization")
			lastPutBody = string(body)
			mu.Unlock()
			w.WriteHeader(http.StatusOK)
		default:
			http.NotFound(w, r)
		}
	})
	ctx := context.Background()
	resources := []Resource{{"displayName": "Task", "uniqueId": "t1", "externalUrl": "https://rivicq.com/findings/1"}}
	if _, err := c.PutResources(ctx, ResourceSecurityTask, "res_1", resources); err != nil {
		t.Fatalf("put: %v", err)
	}
	if _, err := c.PutResources(ctx, ResourceSecurityTask, "res_1", resources); err != nil {
		t.Fatalf("second put: %v", err)
	}
	if atomic.LoadInt32(&tokenCalls) != 1 {
		t.Fatalf("token minted %d times, want 1 (cached)", tokenCalls)
	}
	if atomic.LoadInt32(&putCalls) != 2 {
		t.Fatalf("put calls = %d", putCalls)
	}
	mu.Lock()
	defer mu.Unlock()
	if lastPutAuth != "Bearer vat_token" {
		t.Fatalf("authorization = %q", lastPutAuth)
	}
	var tokBody map[string]string
	if err := json.Unmarshal([]byte(lastTokenBody), &tokBody); err != nil {
		t.Fatalf("token body: %v", err)
	}
	if tokBody["grant_type"] != "client_credentials" || tokBody["client_id"] != "vci_test" || tokBody["client_secret"] != "vcs_test" {
		t.Fatalf("unexpected token request: %v", tokBody)
	}
	if !strings.Contains(tokBody["scope"], ScopeWriteResource) {
		t.Fatalf("missing write scope: %v", tokBody["scope"])
	}
	var putBody map[string]any
	if err := json.Unmarshal([]byte(lastPutBody), &putBody); err != nil {
		t.Fatalf("put body: %v", err)
	}
	if putBody["resourceId"] != "res_1" {
		t.Fatalf("resourceId = %v", putBody["resourceId"])
	}
}

func TestPutRetries429ThenSucceeds(t *testing.T) {
	var puts int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/oauth/token":
			_, _ = w.Write([]byte(`{"access_token":"vat_token","expires_in":3600}`))
		case "/v1/resources/security_task":
			if atomic.AddInt32(&puts, 1) == 1 {
				w.Header().Set("Retry-After", "0")
				w.WriteHeader(http.StatusTooManyRequests)
				return
			}
			w.WriteHeader(http.StatusOK)
		}
	}))
	defer server.Close()
	c, err := NewClient(Config{
		BaseURL: server.URL, ClientID: "vci", ClientSecret: "vcs", HTTPClient: server.Client(),
		Retry:                 connectors.RetryPolicy{MaxAttempts: 3, BaseDelay: time.Millisecond, MaxDelay: 2 * time.Millisecond},
		APIRateLimitPerMinute: 60000, OAuthRateLimitPerMinute: 60000,
	})
	if err != nil {
		t.Fatal(err)
	}
	res, err := c.PutResources(context.Background(), ResourceSecurityTask, "res", []Resource{{"displayName": "t", "uniqueId": "u", "externalUrl": "https://rivicq.com/x"}})
	if err != nil {
		t.Fatalf("put after retry: %v", err)
	}
	if res.Attempts != 2 || atomic.LoadInt32(&puts) != 2 {
		t.Fatalf("attempts=%d puts=%d", res.Attempts, puts)
	}
}

func TestNewClientRejectsNonBuildIntegrationScopes(t *testing.T) {
	_, err := NewClient(Config{
		BaseURL: defaultTestBase, ClientID: "vci", ClientSecret: "vcs",
		Scopes: []string{"vanta-api.all:read"},
	})
	if err == nil || !strings.Contains(err.Error(), "not a Build Integrations scope") {
		t.Fatalf("expected scope rejection, got %v", err)
	}
}

const defaultTestBase = "https://api.vanta.test"

func TestNewClientRejectsInsecureBaseURL(t *testing.T) {
	if _, err := NewClient(Config{BaseURL: "http://api.vanta.com", ClientID: "vci", ClientSecret: "vcs"}); err == nil {
		t.Fatal("accepted http base URL for a non-local host")
	}
}

func TestPublicAuthorizationExchangeRefreshAndSuspend(t *testing.T) {
	var paths []string
	var mu sync.Mutex
	var refreshBody string
	c, _ := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		mu.Lock()
		paths = append(paths, r.URL.Path)
		mu.Unlock()
		switch r.URL.Path {
		case "/oauth/token":
			var req map[string]string
			_ = json.Unmarshal(body, &req)
			switch req["grant_type"] {
			case "authorization_code":
				if req["code"] != "vac_code" || req["source_id"] != "acct_1" || req["redirect_uri"] != "https://rivicq.com/cb" {
					t.Errorf("bad auth code request: %v", req)
				}
				_, _ = w.Write([]byte(`{"access_token":"vat_a","refresh_token":"var_r1","expires_in":3600}`))
			case "refresh_token":
				mu.Lock()
				refreshBody = string(body)
				mu.Unlock()
				_, _ = w.Write([]byte(`{"access_token":"vat_a2","refresh_token":"var_r2","expires_in":3600}`))
			default:
				t.Errorf("unexpected grant %q", req["grant_type"])
			}
		case "/v1/oauth/token/suspend":
			_, _ = w.Write([]byte(`{}`))
		default:
			http.NotFound(w, r)
		}
	})
	ctx := context.Background()
	tok, _, err := c.ExchangeAuthorizationCode(ctx, "vac_code", "acct_1", "https://rivicq.com/cb")
	if err != nil || tok.RefreshToken != "var_r1" {
		t.Fatalf("exchange: %+v %v", tok, err)
	}
	// Force expiry so EnsureToken refreshes with the rotating refresh token.
	c.SeedTokens("vat_a", "var_r1", time.Now().Add(-time.Minute))
	access, err := c.EnsureToken(ctx)
	if err != nil || access != "vat_a2" {
		t.Fatalf("ensure after expiry: %q %v", access, err)
	}
	if c.RefreshToken() != "var_r2" {
		t.Fatalf("rotated refresh token not stored: %q", c.RefreshToken())
	}
	if err := c.SuspendToken(ctx, "var_r2"); err != nil {
		t.Fatalf("suspend: %v", err)
	}
	if c.RefreshToken() != "" {
		t.Fatalf("token not cleared after suspend")
	}
	if !strings.Contains(refreshBody, "var_r1") {
		t.Fatalf("refresh request did not use stored refresh token: %s", refreshBody)
	}
}

func TestPutRejectsUnsafePayloads(t *testing.T) {
	c, _ := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		t.Errorf("no HTTP call expected, got %s %s", r.Method, r.URL.Path)
	})
	ctx := context.Background()
	cases := []struct {
		name       string
		resType    string
		resourceID string
		resources  []Resource
	}{
		{"empty", ResourceSecurityTask, "r", nil},
		{"missing resource id", ResourceSecurityTask, "", []Resource{{"displayName": "x", "uniqueId": "u", "externalUrl": "https://rivicq.com/x"}}},
		{"unsupported type", "manage_vanta_controls", "r", []Resource{{"displayName": "x", "uniqueId": "u", "externalUrl": "https://rivicq.com/x"}}},
		{"http external url", ResourceSecurityTask, "r", []Resource{{"displayName": "x", "uniqueId": "u", "externalUrl": "http://rivicq.com/x"}}},
		{"duplicate unique id", ResourceSecurityTask, "r", []Resource{
			{"displayName": "x", "uniqueId": "u", "externalUrl": "https://rivicq.com/x"},
			{"displayName": "y", "uniqueId": "u", "externalUrl": "https://rivicq.com/y"},
		}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := c.PutResources(ctx, tc.resType, tc.resourceID, tc.resources); err == nil {
				t.Fatalf("expected error")
			}
		})
	}
}
