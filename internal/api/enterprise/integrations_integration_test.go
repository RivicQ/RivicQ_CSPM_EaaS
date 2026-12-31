//go:build integration

package enterprise

import (
	"bytes"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	_ "github.com/lib/pq"
	"github.com/rivic-q/cryptobom-saas/internal/api/shared"
	"github.com/rivic-q/cryptobom-saas/internal/connectors"
	"github.com/rivic-q/cryptobom-saas/internal/database"
	"github.com/rivic-q/cryptobom-saas/internal/vanta"
	"github.com/sirupsen/logrus"
)

// These tests run against a disposable PostgreSQL database and are excluded
// from the default build. Run with:
//
//	RIVICQ_TEST_DATABASE_URL='postgres://user@localhost/rivicq_integrations_test?sslmode=disable' \
//	  go test -tags integration ./internal/api/enterprise/ -run Integration -count=1

func integrationTestDB(t *testing.T) *database.EnterpriseDB {
	t.Helper()
	dsn := os.Getenv("RIVICQ_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("set RIVICQ_TEST_DATABASE_URL to run PostgreSQL integration tests")
	}
	sqlDB, err := sql.Open("postgres", dsn)
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	if err := sqlDB.Ping(); err != nil {
		t.Fatalf("ping: %v", err)
	}
	t.Cleanup(func() { _ = sqlDB.Close() })
	if _, err := sqlDB.Exec(`DROP SCHEMA public CASCADE; CREATE SCHEMA public;`); err != nil {
		t.Fatalf("reset schema: %v", err)
	}
	logger := logrus.New()
	logger.SetLevel(logrus.ErrorLevel)
	if err := database.ApplyMigrations(sqlDB, logger, database.CoreMigrations()); err != nil {
		t.Fatalf("core migrations: %v", err)
	}
	edb := database.NewEnterpriseDBFromSQL(sqlDB, logger)
	if err := database.RunEnterpriseMigrations(edb); err != nil {
		t.Fatalf("enterprise migrations: %v", err)
	}
	for _, tenantID := range []string{"tenant-a", "tenant-b", "public"} {
		if _, err := sqlDB.Exec(`INSERT INTO tenants (id, name, domain) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING`,
			tenantID, tenantID, tenantID+".example"); err != nil {
			t.Fatalf("seed tenant %s: %v", tenantID, err)
		}
	}
	return edb
}

func integrationTestRouter(edb *database.EnterpriseDB) (*gin.Engine, *IntegrationHandler) {
	gin.SetMode(gin.TestMode)
	logger := logrus.New()
	logger.SetLevel(logrus.ErrorLevel)
	h := NewIntegrationHandler(edb, logger)
	r := gin.New()
	api := r.Group("/api/v1")
	h.SetupRoutes(api, func(c *gin.Context) {
		tenantID := c.GetHeader("X-Test-Tenant")
		role := c.GetHeader("X-Test-Role")
		if tenantID == "" || role == "" {
			c.AbortWithStatus(http.StatusUnauthorized)
			return
		}
		c.Set("tenant_id", tenantID)
		c.Set("user_id", "user-"+tenantID)
		c.Set("role", role)
		c.Next()
	})
	return r, h
}

func integrationDo(t *testing.T, r http.Handler, method, path, tenant, role, body string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, path, bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	if tenant != "" {
		req.Header.Set("X-Test-Tenant", tenant)
	}
	if role != "" {
		req.Header.Set("X-Test-Role", role)
	}
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)
	return rec
}

func integrationKey(t *testing.T) string {
	raw := make([]byte, 32)
	for i := range raw {
		raw[i] = byte(i + 1)
	}
	key := base64.StdEncoding.EncodeToString(raw)
	t.Setenv(connectors.EnvEncryptionKey, key)
	return key
}

type mockVantaState struct {
	mu          sync.Mutex
	tokenGrants []string
	refreshSeen []string
	puts        []mockVantaPut
	suspended   []string
}

type mockVantaPut struct {
	ResourceType string
	ResourceID   string
	Resources    []map[string]any
}

func (m *mockVantaState) putCount(resourceType string) int {
	m.mu.Lock()
	defer m.mu.Unlock()
	n := 0
	for _, p := range m.puts {
		if p.ResourceType == resourceType {
			n++
		}
	}
	return n
}

func newMockVanta(t *testing.T) (*httptest.Server, *mockVantaState) {
	t.Helper()
	state := &mockVantaState{}
	mux := http.NewServeMux()
	mux.HandleFunc("/oauth/token", func(w http.ResponseWriter, r *http.Request) {
		var body map[string]any
		_ = json.NewDecoder(r.Body).Decode(&body)
		grant, _ := body["grant_type"].(string)
		state.mu.Lock()
		state.tokenGrants = append(state.tokenGrants, grant)
		switch grant {
		case "refresh_token":
			if rt, _ := body["refresh_token"].(string); rt != "" {
				state.refreshSeen = append(state.refreshSeen, rt)
			}
		}
		state.mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		switch grant {
		case "client_credentials":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"access_token": "access-private-1", "token_type": "Bearer", "expires_in": 3600,
			})
		case "authorization_code":
			if body["code"] != "auth-code-1" || body["source_id"] != "source-1" || body["redirect_uri"] != "https://app.rivicq.example/oauth/callback" {
				http.Error(w, `{"error":"invalid_grant"}`, http.StatusBadRequest)
				return
			}
			_ = json.NewEncoder(w).Encode(map[string]any{
				"access_token": "access-pub-1", "refresh_token": "refresh-pub-1", "token_type": "Bearer", "expires_in": 60,
				"scope": strings.Join(vanta.DefaultScopes(), " "),
			})
		case "refresh_token":
			if body["refresh_token"] != "refresh-pub-1" {
				http.Error(w, `{"error":"invalid_grant"}`, http.StatusBadRequest)
				return
			}
			_ = json.NewEncoder(w).Encode(map[string]any{
				"access_token": "access-pub-2", "refresh_token": "refresh-pub-2", "token_type": "Bearer", "expires_in": 3600,
			})
		default:
			http.Error(w, `{"error":"unsupported_grant_type"}`, http.StatusBadRequest)
		}
	})
	mux.HandleFunc("/v1/resources/", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPut {
			http.Error(w, "method", http.StatusMethodNotAllowed)
			return
		}
		if !strings.HasPrefix(r.Header.Get("Authorization"), "Bearer ") {
			http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
			return
		}
		rtype := strings.TrimPrefix(r.URL.Path, "/v1/resources/")
		var body struct {
			ResourceID string           `json:"resourceId"`
			Resources  []map[string]any `json:"resources"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			http.Error(w, `{"error":"bad_json"}`, http.StatusBadRequest)
			return
		}
		if strings.TrimSpace(body.ResourceID) == "" || len(body.Resources) == 0 {
			http.Error(w, `{"error":"invalid_payload"}`, http.StatusBadRequest)
			return
		}
		state.mu.Lock()
		state.puts = append(state.puts, mockVantaPut{ResourceType: rtype, ResourceID: body.ResourceID, Resources: body.Resources})
		state.mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"ok":true}`))
	})
	mux.HandleFunc("/v1/oauth/token/suspend", func(w http.ResponseWriter, r *http.Request) {
		var body map[string]string
		_ = json.NewDecoder(r.Body).Decode(&body)
		state.mu.Lock()
		state.suspended = append(state.suspended, body["token"])
		state.mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{}`))
	})
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)
	return srv, state
}

func withFixtureFindings(t *testing.T) {
	t.Helper()
	prev := integrationFindingsSource
	ts := time.Now().UTC().Add(-time.Hour)
	integrationFindingsSource = func(_ *gin.Context) []shared.ConnectorFinding {
		return []shared.ConnectorFinding{
			{
				ID: "f-open", Fingerprint: "fp-open", RuleID: "RSA_KEY_SIZE", Title: "RSA 1024-bit key",
				Description: "RSA key below 2048 bits", Severity: "high", Category: "crypto",
				Asset: "payments-api", FilePath: "internal/tls/server.go", Remediation: "Rotate to RSA 3072+",
				Status: "new", CreatedAt: ts, UpdatedAt: ts,
			},
			{
				ID: "f-cve", Fingerprint: "fp-cve", RuleID: "CVE-2024-0001", Title: "Vulnerable crypto library",
				Description: "Library version is affected by CVE-2024-0001", Severity: "critical", Category: "sca",
				CVE: "CVE-2024-0001", CVSS: 9.8, PackageName: "crypto-lib", PackageVersion: "1.0.0",
				Asset: "payments-api", Remediation: "Upgrade crypto-lib to 1.0.1", Status: "new",
				CreatedAt: ts, UpdatedAt: ts,
			},
			{
				ID: "f-resolved", Fingerprint: "fp-resolved", RuleID: "TLS1.0", Title: "TLS 1.0 endpoint",
				Description: "Deprecated TLS 1.0 server", Severity: "medium", Category: "crypto",
				Asset: "legacy-gateway", Remediation: "Disable TLS 1.0", Status: "resolved",
				CreatedAt: ts, UpdatedAt: ts,
			},
		}
	}
	t.Cleanup(func() { integrationFindingsSource = prev })
}

func decodeConnectorID(t *testing.T, rec *httptest.ResponseRecorder) string {
	t.Helper()
	var body struct {
		Connector struct {
			ID string `json:"id"`
		} `json:"connector"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || body.Connector.ID == "" {
		t.Fatalf("failed to decode connector id: %v body=%s", err, rec.Body.String())
	}
	return body.Connector.ID
}

func TestIntegrationVantaPrivateLifecycleAndTenantIsolation(t *testing.T) {
	edb := integrationTestDB(t)
	r, _ := integrationTestRouter(edb)
	srv, mock := newMockVanta(t)
	withFixtureFindings(t)

	// Without a sealing key, connector creation must fail closed.
	t.Setenv(connectors.EnvEncryptionKey, "")
	if rec := integrationDo(t, r, http.MethodPost, "/api/v1/integrations/connectors", "tenant-a", "admin",
		fmt.Sprintf(`{"provider":"vanta","name":"Vanta","base_url":%q,"client_id":"vci_test","client_secret":"vanta-top-secret"}`, srv.URL)); rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("create without key = %d, want 503: %s", rec.Code, rec.Body.String())
	}

	integrationKey(t)

	createBody := fmt.Sprintf(`{
		"provider":"vanta","name":"Vanta production","environment":"private",
		"base_url":%q,"client_id":"vci_test","client_secret":"vanta-top-secret",
		"external_url_base":"https://rivicq.example.com","owner":"security@rivicq.example",
		"resource_ids":{"security_task":"res-tasks-1","custom_resource":"res-custom-1"}
	}`, srv.URL)
	rec := integrationDo(t, r, http.MethodPost, "/api/v1/integrations/connectors", "tenant-a", "admin", createBody)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create = %d, want 201: %s", rec.Code, rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), "vanta-top-secret") {
		t.Fatalf("create response leaked client_secret: %s", rec.Body.String())
	}
	id := decodeConnectorID(t, rec)

	// Credentials must be sealed in the database, never plaintext.
	var cipher, hint string
	if err := edb.QueryRow(`SELECT credential_ciphertext, credential_hint FROM integration_connectors WHERE id = $1 AND tenant_id = 'tenant-a'`, id).
		Scan(&cipher, &hint); err != nil {
		t.Fatalf("read stored credential: %v", err)
	}
	if cipher == "" || strings.Contains(cipher, "vanta-top-secret") || strings.Contains(cipher, "vci_test") {
		t.Fatalf("stored credential is not sealed: %q", cipher)
	}
	keyBytes, _ := connectors.EncryptionKeyFromEnv()
	plain, err := connectors.DecryptSecret(cipher, keyBytes, connectors.CredentialAAD("tenant-a", id))
	if err != nil {
		t.Fatalf("decrypt stored credential: %v", err)
	}
	if err := json.Unmarshal(plain, &vantaCredentials{}); err != nil {
		t.Fatalf("stored credential is not vanta credentials: %v (%s)", err, plain)
	}
	if hint == "" || strings.Contains(hint, "vanta-top-secret") {
		t.Fatalf("unexpected credential hint %q", hint)
	}

	if rec := integrationDo(t, r, http.MethodPost, "/api/v1/integrations/connectors", "tenant-a", "viewer", createBody); rec.Code != http.StatusForbidden {
		t.Fatalf("viewer create = %d, want 403: %s", rec.Code, rec.Body.String())
	}

	// Viewer can read; tenant B cannot see or touch tenant A's connector.
	if rec := integrationDo(t, r, http.MethodGet, "/api/v1/integrations/connectors/"+id, "tenant-a", "viewer", ""); rec.Code != http.StatusOK {
		t.Fatalf("viewer get = %d, want 200: %s", rec.Code, rec.Body.String())
	}
	if rec := integrationDo(t, r, http.MethodGet, "/api/v1/integrations/connectors", "tenant-b", "admin", ""); rec.Code != http.StatusOK || strings.Contains(rec.Body.String(), id) {
		t.Fatalf("tenant B list leaked tenant A connector: %d %s", rec.Code, rec.Body.String())
	}
	for _, tc := range []struct{ method, path, body string }{
		{http.MethodGet, "/api/v1/integrations/connectors/" + id, ""},
		{http.MethodPatch, "/api/v1/integrations/connectors/" + id, `{"name":"hijacked"}`},
		{http.MethodPost, "/api/v1/integrations/connectors/" + id + "/test", ""},
		{http.MethodPost, "/api/v1/integrations/connectors/" + id + "/sync", ""},
		{http.MethodGet, "/api/v1/integrations/connectors/" + id + "/runs", ""},
		{http.MethodPost, "/api/v1/integrations/connectors/" + id + "/oauth/exchange", `{"code":"x"}`},
		{http.MethodDelete, "/api/v1/integrations/connectors/" + id, ""},
	} {
		if rec := integrationDo(t, r, tc.method, tc.path, "tenant-b", "admin", tc.body); rec.Code != http.StatusNotFound {
			t.Fatalf("tenant B %s %s = %d, want 404: %s", tc.method, tc.path, rec.Code, rec.Body.String())
		}
	}

	// Credential test.
	if rec := integrationDo(t, r, http.MethodPost, "/api/v1/integrations/connectors/"+id+"/test", "tenant-a", "operator", ""); rec.Code != http.StatusOK {
		t.Fatalf("test connector = %d, want 200: %s", rec.Code, rec.Body.String())
	}
	mock.mu.Lock()
	if len(mock.tokenGrants) == 0 || mock.tokenGrants[0] != "client_credentials" {
		t.Fatalf("expected client_credentials token mint, got %v", mock.tokenGrants)
	}
	mock.mu.Unlock()

	// First sync pushes state-of-world for configured resource types.
	rec = integrationDo(t, r, http.MethodPost, "/api/v1/integrations/connectors/"+id+"/sync", "tenant-a", "operator", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("sync = %d, want 200: %s", rec.Code, rec.Body.String())
	}
	var syncResp struct {
		Status  string               `json:"status"`
		Runs    []integrationRunView `json:"runs"`
		Skipped []map[string]any     `json:"skipped"`
		Notes   []string             `json:"notes"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &syncResp); err != nil {
		t.Fatalf("decode sync: %v", err)
	}
	if syncResp.Status != "success" || len(syncResp.Runs) != 2 {
		t.Fatalf("unexpected sync result: status=%s runs=%d body=%s", syncResp.Status, len(syncResp.Runs), rec.Body.String())
	}
	for _, run := range syncResp.Runs {
		if run.Status != "success" || run.ResourceCount == 0 || run.PayloadHash == "" {
			t.Fatalf("unexpected run: %+v", run)
		}
	}
	if mock.putCount("security_task") != 1 || mock.putCount("custom_resource") != 1 {
		t.Fatalf("unexpected PUT counts: tasks=%d custom=%d", mock.putCount("security_task"), mock.putCount("custom_resource"))
	}
	mock.mu.Lock()
	for _, p := range mock.puts {
		wantID := map[string]string{"security_task": "res-tasks-1", "custom_resource": "res-custom-1"}[p.ResourceType]
		if p.ResourceID != wantID {
			t.Fatalf("PUT %s used resourceId %q, want %q", p.ResourceType, p.ResourceID, wantID)
		}
	}
	mock.mu.Unlock()
	if len(syncResp.Skipped) == 0 {
		t.Fatalf("expected unconfigured resource types to be reported as skipped: %s", rec.Body.String())
	}

	// Second sync without changes must be a no-op (idempotent hash short-circuit).
	rec = integrationDo(t, r, http.MethodPost, "/api/v1/integrations/connectors/"+id+"/sync", "tenant-a", "operator", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("second sync = %d: %s", rec.Code, rec.Body.String())
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &syncResp); err != nil {
		t.Fatalf("decode second sync: %v", err)
	}
	for _, run := range syncResp.Runs {
		if run.Status != "unchanged" {
			t.Fatalf("expected unchanged run, got %+v", run)
		}
	}
	if mock.putCount("security_task") != 1 || mock.putCount("custom_resource") != 1 {
		t.Fatalf("unchanged sync must not call Vanta: tasks=%d custom=%d", mock.putCount("security_task"), mock.putCount("custom_resource"))
	}

	// Force sync re-sends anyway.
	rec = integrationDo(t, r, http.MethodPost, "/api/v1/integrations/connectors/"+id+"/sync", "tenant-a", "operator", `{"force":true}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("force sync = %d: %s", rec.Code, rec.Body.String())
	}
	if mock.putCount("security_task") != 2 || mock.putCount("custom_resource") != 2 {
		t.Fatalf("force sync should re-send: tasks=%d custom=%d", mock.putCount("security_task"), mock.putCount("custom_resource"))
	}

	// Run history is tenant scoped and newest first.
	rec = integrationDo(t, r, http.MethodGet, "/api/v1/integrations/connectors/"+id+"/runs", "tenant-a", "viewer", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("runs = %d: %s", rec.Code, rec.Body.String())
	}
	var runsBody struct {
		Runs  []integrationRunView `json:"runs"`
		Total int                  `json:"total"`
	}
	_ = json.Unmarshal(rec.Body.Bytes(), &runsBody)
	if runsBody.Total != 6 {
		t.Fatalf("expected 6 runs, got %d: %s", runsBody.Total, rec.Body.String())
	}
	if runsBody.Runs[0].StartedAt.Before(runsBody.Runs[len(runsBody.Runs)-1].StartedAt) {
		t.Fatal("runs must be newest first")
	}

	// PATCH disable blocks test and sync.
	rec = integrationDo(t, r, http.MethodPatch, "/api/v1/integrations/connectors/"+id, "tenant-a", "admin", `{"status":"disabled"}`)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"status":"disabled"`) {
		t.Fatalf("disable = %d: %s", rec.Code, rec.Body.String())
	}
	if rec := integrationDo(t, r, http.MethodPost, "/api/v1/integrations/connectors/"+id+"/sync", "tenant-a", "operator", ""); rec.Code != http.StatusConflict {
		t.Fatalf("sync disabled = %d, want 409: %s", rec.Code, rec.Body.String())
	}
	if rec := integrationDo(t, r, http.MethodPost, "/api/v1/integrations/connectors/"+id+"/test", "tenant-a", "operator", ""); rec.Code != http.StatusConflict {
		t.Fatalf("test disabled = %d, want 409: %s", rec.Code, rec.Body.String())
	}

	// Delete removes the connector and cascades its run history.
	if rec := integrationDo(t, r, http.MethodDelete, "/api/v1/integrations/connectors/"+id, "tenant-a", "admin", ""); rec.Code != http.StatusOK {
		t.Fatalf("delete = %d: %s", rec.Code, rec.Body.String())
	}
	var runsLeft int
	if err := edb.QueryRow(`SELECT COUNT(*) FROM integration_sync_runs WHERE connector_id = $1`, id).Scan(&runsLeft); err != nil || runsLeft != 0 {
		t.Fatalf("run history not cascaded: count=%d err=%v", runsLeft, err)
	}
}

func TestIntegrationVantaPublicOAuthAndRefreshRotation(t *testing.T) {
	edb := integrationTestDB(t)
	r, _ := integrationTestRouter(edb)
	srv, mock := newMockVanta(t)
	withFixtureFindings(t)
	integrationKey(t)

	createBody := fmt.Sprintf(`{
		"provider":"vanta","name":"Vanta marketplace","environment":"public",
		"base_url":%q,"client_id":"vci_public","client_secret":"public-secret",
		"external_url_base":"https://rivicq.example.com",
		"redirect_uri":"https://app.rivicq.example/oauth/callback",
		"resource_ids":{"security_task":"res-public-tasks"}
	}`, srv.URL)
	rec := integrationDo(t, r, http.MethodPost, "/api/v1/integrations/connectors", "tenant-a", "admin", createBody)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create public = %d: %s", rec.Code, rec.Body.String())
	}
	id := decodeConnectorID(t, rec)

	// Public connectors must not mint client_credentials tokens before authorization.
	if rec := integrationDo(t, r, http.MethodPost, "/api/v1/integrations/connectors/"+id+"/test", "tenant-a", "operator", ""); rec.Code != http.StatusConflict {
		t.Fatalf("test before OAuth = %d, want 409: %s", rec.Code, rec.Body.String())
	}
	if rec := integrationDo(t, r, http.MethodPost, "/api/v1/integrations/connectors/"+id+"/sync", "tenant-a", "operator", ""); rec.Code != http.StatusConflict {
		t.Fatalf("sync before OAuth = %d, want 409: %s", rec.Code, rec.Body.String())
	}
	mock.mu.Lock()
	if len(mock.tokenGrants) != 0 {
		t.Fatalf("no token call may happen before OAuth, got %v", mock.tokenGrants)
	}
	mock.mu.Unlock()

	// Wrong code is rejected upstream and reported without leaking anything.
	if rec := integrationDo(t, r, http.MethodPost, "/api/v1/integrations/connectors/"+id+"/oauth/exchange", "tenant-a", "admin",
		`{"code":"wrong","source_id":"source-1","redirect_uri":"https://app.rivicq.example/oauth/callback"}`); rec.Code != http.StatusBadGateway {
		t.Fatalf("bad exchange = %d, want 502: %s", rec.Code, rec.Body.String())
	}

	rec = integrationDo(t, r, http.MethodPost, "/api/v1/integrations/connectors/"+id+"/oauth/exchange", "tenant-a", "admin",
		`{"code":"auth-code-1","source_id":"source-1"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("exchange = %d: %s", rec.Code, rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), "refresh-pub-1") || strings.Contains(rec.Body.String(), "access-pub-1") {
		t.Fatalf("exchange response leaked tokens: %s", rec.Body.String())
	}

	decryptStored := func() vantaCredentials {
		t.Helper()
		var cipher string
		if err := edb.QueryRow(`SELECT credential_ciphertext FROM integration_connectors WHERE id = $1 AND tenant_id = 'tenant-a'`, id).Scan(&cipher); err != nil {
			t.Fatalf("read cipher: %v", err)
		}
		kb, _ := connectors.EncryptionKeyFromEnv()
		raw, err := connectors.DecryptSecret(cipher, kb, connectors.CredentialAAD("tenant-a", id))
		if err != nil {
			t.Fatalf("decrypt: %v", err)
		}
		var c vantaCredentials
		if err := json.Unmarshal(raw, &c); err != nil {
			t.Fatalf("unmarshal: %v", err)
		}
		return c
	}
	if c := decryptStored(); c.RefreshToken != "refresh-pub-1" || c.AccessToken != "access-pub-1" {
		t.Fatalf("unexpected stored tokens after exchange: %+v", c)
	}

	// Exchange token has a 60s lifetime (inside the refresh window), so sync
	// must refresh, rotate the refresh token, and persist the new pair.
	rec = integrationDo(t, r, http.MethodPost, "/api/v1/integrations/connectors/"+id+"/sync", "tenant-a", "operator", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("sync after OAuth = %d: %s", rec.Code, rec.Body.String())
	}
	var syncResp struct {
		Status string               `json:"status"`
		Runs   []integrationRunView `json:"runs"`
	}
	_ = json.Unmarshal(rec.Body.Bytes(), &syncResp)
	if syncResp.Status != "success" || len(syncResp.Runs) != 1 || syncResp.Runs[0].ResourceType != "security_task" {
		t.Fatalf("unexpected public sync result: %s", rec.Body.String())
	}
	mock.mu.Lock()
	sawRefresh := false
	for _, g := range mock.tokenGrants {
		if g == "refresh_token" {
			sawRefresh = true
		}
		if g == "client_credentials" {
			t.Fatalf("public connector must never use client_credentials: %v", mock.tokenGrants)
		}
	}
	refreshSeen := append([]string(nil), mock.refreshSeen...)
	mock.mu.Unlock()
	if !sawRefresh || len(refreshSeen) != 1 || refreshSeen[0] != "refresh-pub-1" {
		t.Fatalf("expected refresh grant with stored refresh token, grants=%v seen=%v", mock.tokenGrants, refreshSeen)
	}
	if c := decryptStored(); c.RefreshToken != "refresh-pub-2" || c.AccessToken != "access-pub-2" {
		t.Fatalf("rotated tokens not persisted: %+v", c)
	}
	if mock.putCount("custom_resource") != 0 {
		t.Fatal("public sync must never send custom_resource")
	}
	var tokenExpires *time.Time
	if err := edb.QueryRow(`SELECT token_expires_at FROM integration_connectors WHERE id = $1`, id).Scan(&tokenExpires); err != nil || tokenExpires == nil {
		t.Fatalf("token expiry not recorded: err=%v", err)
	}

	// Deleting the connector revokes the persisted refresh token upstream.
	if rec := integrationDo(t, r, http.MethodDelete, "/api/v1/integrations/connectors/"+id, "tenant-a", "admin", ""); rec.Code != http.StatusOK {
		t.Fatalf("delete = %d: %s", rec.Code, rec.Body.String())
	}
	mock.mu.Lock()
	defer mock.mu.Unlock()
	if len(mock.suspended) != 1 || mock.suspended[0] != "refresh-pub-2" {
		t.Fatalf("expected refresh token suspension on delete, got %v", mock.suspended)
	}
}
