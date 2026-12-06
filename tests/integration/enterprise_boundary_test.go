//go:build integration && enterprise

package integration

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/rivic-q/cryptobom-saas/internal/api/enterprise"
	"github.com/rivic-q/cryptobom-saas/internal/auth"
	"github.com/rivic-q/cryptobom-saas/internal/config"
	"github.com/rivic-q/cryptobom-saas/internal/database"
)

func enterpriseLicense(t *testing.T) {
	t.Helper()
	const secret = "integration-license-signing-secret"
	exp := time.Now().UTC().Add(time.Hour).Unix()
	msg := fmt.Sprintf("*.%d", exp)
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write([]byte(msg))
	t.Setenv("CRYPTOBOM_LICENSE_SIGNING_KEY", secret)
	t.Setenv("CRYPTOBOM_LICENSE_KEY", fmt.Sprintf("cryptobom-beta-v1.%s.%s", msg, hex.EncodeToString(mac.Sum(nil))))
	t.Setenv("CRYPTOBOM_LICENSE_TENANT_ID", "")
	t.Setenv("CRYPTOBOM_TENANT_ID", "")
	t.Setenv("CRYPTOBOM_CUSTOMER_ID", "")
}

func TestEnterpriseRouteBoundary(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db := openTestDB(t)
	resetSchema(t, db)
	logger := quietLogger()
	if err := database.ApplyMigrations(db, logger, database.CoreMigrations()); err != nil {
		t.Fatalf("apply migrations: %v", err)
	}
	wrapped := &database.DB{DB: db, Queries: database.NewQueries(db)}

	t.Setenv("AUTH_JWT_SECRET", strings.Repeat("enterprise-boundary-jwt-", 3))
	t.Setenv("AUTH_BOOTSTRAP_EMAIL", "boundary@enterprise.test")
	t.Setenv("AUTH_BOOTSTRAP_PASSWORD", "Enterprise-Boundary-42!")
	t.Setenv("CRYPTOBOM_LICENSE_KEY", "")
	t.Setenv("CRYPTOBOM_LICENSE_SIGNING_KEY", "")

	cfg, err := config.LoadEnterprise()
	if err != nil {
		t.Fatalf("load enterprise config: %v", err)
	}
	r := gin.New()
	api := r.Group("/api/v1")
	enterprise.SetupRoutes(api, wrapped, logger, cfg)

	mustExec(t, db, `INSERT INTO tenants (id, name, domain) VALUES ('tenant-b', 'B', 'b.example')
		ON CONFLICT (id) DO NOTHING`)
	mustExec(t, db, `INSERT INTO cbom_reports (id, tenant_id, name, version, cyclonedx_bom, status)
		VALUES ('88888888-8888-4888-8888-888888888888', 'tenant-b', 'B report', '1', '{}'::jsonb, 'completed')
		ON CONFLICT (id) DO NOTHING`)

	do := func(method, path, body, token string) *httptest.ResponseRecorder {
		t.Helper()
		req := httptest.NewRequest(method, path, bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, req)
		return rec
	}

	if rec := do(http.MethodGet, "/api/v1/cbom", "", ""); rec.Code != http.StatusUnauthorized {
		t.Fatalf("anonymous without license = %d, want 401: %s", rec.Code, rec.Body.String())
	}

	// License state must never be observable to an anonymous caller, and no
	// non-public enterprise route may be mounted ahead of the auth gate.
	for _, rt := range r.Routes() {
		if !strings.HasPrefix(rt.Path, "/api/v1/") || auth.IsPublicRoute(rt.Method, rt.Path) {
			continue
		}
		path := strings.ReplaceAll(rt.Path, ":id", "boundary-id")
		if rec := do(rt.Method, path, "", ""); rec.Code != http.StatusUnauthorized {
			t.Errorf("anonymous %s %s = %d, want 401: %s", rt.Method, rt.Path, rec.Code, rec.Body.String())
		}
	}

	login := do(http.MethodPost, "/api/v1/auth/login", `{"email":"boundary@enterprise.test","password":"Enterprise-Boundary-42!"}`, "")
	if login.Code != http.StatusOK {
		t.Fatalf("login = %d, want 200: %s", login.Code, login.Body.String())
	}
	var loginBody struct {
		AccessToken string `json:"access_token"`
	}
	if err := json.Unmarshal(login.Body.Bytes(), &loginBody); err != nil || loginBody.AccessToken == "" {
		t.Fatalf("login token missing: %v body=%s", err, login.Body.String())
	}

	if rec := do(http.MethodGet, "/api/v1/cbom", "", loginBody.AccessToken); rec.Code != http.StatusForbidden {
		t.Fatalf("authenticated without license = %d, want 403: %s", rec.Code, rec.Body.String())
	}

	enterpriseLicense(t)
	if rec := do(http.MethodGet, "/api/v1/cbom", "", loginBody.AccessToken); rec.Code != http.StatusOK {
		t.Fatalf("authenticated with valid license = %d, want 200: %s", rec.Code, rec.Body.String())
	}
	if rec := do(http.MethodGet, "/api/v1/cbom/88888888-8888-4888-8888-888888888888", "", loginBody.AccessToken); rec.Code != http.StatusNotFound {
		t.Fatalf("cross-tenant report = %d, want 404: %s", rec.Code, rec.Body.String())
	}
}
