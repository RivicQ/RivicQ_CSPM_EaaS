//go:build integration

package integration

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/pquerna/otp/totp"
	"github.com/rivic-q/cryptobom-saas/internal/api/shared"
	"github.com/rivic-q/cryptobom-saas/internal/database"
	"github.com/stretchr/testify/require"
)

// Exercise the registered handlers, permission middleware and SQL store together.
// Run separately before a restore drill to leave only synthetic account data.
func TestPilotPostgresAccountLifecycle(t *testing.T) {
	db := openTestDB(t)
	resetSchema(t, db)
	require.NoError(t, database.ApplyMigrations(db, quietLogger(), database.CoreMigrations()))
	for _, key := range []string{"DEMO_MODE", "RIVICQ_ALLOW_DEMO_MODE", "AUTH_BOOTSTRAP_PASSWORD",
		"CRYPTOBOM_BOOTSTRAP_PASSWORD", "AUTH_ALLOWED_DOMAINS", "AUTH_REQUIRE_VERIFICATION"} {
		t.Setenv(key, "")
	}
	const tenant = "pilot-fixture"
	const email = "pilot-user@example.test"
	t.Setenv("AUTH_DEFAULT_TENANT", tenant)
	t.Setenv("AUTH_ALLOW_REGISTRATION", "true")
	t.Setenv("AUTH_JWT_SECRET", uuid.NewString()+uuid.NewString())
	password := "A9!" + uuid.NewString()
	next := "B8!" + uuid.NewString()
	router := gin.New()
	handle := &database.DB{DB: db}
	service := shared.SetupStandardAuth(router.Group("/api/v1"), handle, quietLogger())

	type body = map[string]string
	call := func(method, route string, data body, bearer string, want int) map[string]any {
		t.Helper()
		payload, err := json.Marshal(data)
		require.NoError(t, err)
		req := httptest.NewRequest(method, "/api/v1/auth/"+route, bytes.NewReader(payload))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Tenant-ID", "unrelated-fixture")
		if bearer != "" {
			req.Header.Set("Authorization", "Bearer "+bearer)
		}
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		require.Equal(t, want, rec.Code, "%s %s", method, route)
		var result map[string]any
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &result))
		return result
	}
	field := func(data map[string]any, key string) string {
		t.Helper()
		v, _ := data[key].(string)
		if v == "" {
			t.Fatalf("missing %s in response", key)
		}
		return v
	}

	call("GET", "me", nil, "", 401)
	registered := call("POST", "register", body{"email": email, "name": "Pilot", "password": password}, "", 201)
	access := field(registered, "access_token")
	me := call("GET", "me", nil, access, 200)
	require.Equal(t, tenant, me["tenant_id"])
	require.Equal(t, "viewer", me["role"])
	call("GET", "workspace/users", nil, access, 403)

	// Role changes must be reflected immediately, even for an existing token.
	setRole := func(role string) {
		t.Helper()
		_, err := db.Exec("UPDATE users SET role = $1 WHERE email = $2", role, email)
		require.NoError(t, err)
		require.Equal(t, role, call("GET", "me", nil, access, 200)["role"])
	}
	setRole("admin")
	call("GET", "workspace/users", nil, access, 200)
	setRole("viewer")
	call("GET", "workspace/users", nil, access, 403)

	original := field(registered, "refresh_token")
	rotated := call("POST", "refresh", body{"refresh_token": original}, "", 200)
	refresh := field(rotated, "refresh_token")
	require.True(t, original != refresh, "refresh credentials must rotate")
	call("POST", "logout", body{"refresh_token": refresh}, field(rotated, "access_token"), 200)
	call("POST", "refresh", body{"refresh_token": refresh}, "", 401)

	login := func(pw string, status int) map[string]any {
		t.Helper()
		return call("POST", "login", body{"email": email, "password": pw}, "", status)
	}
	session := login(password, 200)
	setup := call("POST", "mfa/setup", body{"password": password}, field(session, "access_token"), 200)
	code := func() string {
		t.Helper()
		v, err := totp.GenerateCode(field(setup, "secret"), time.Now())
		require.NoError(t, err)
		return v
	}
	call("POST", "mfa/confirm", body{"code": code()}, field(session, "access_token"), 200)
	challenge := login(password, 200)
	require.Equal(t, true, challenge["mfa_required"])
	_, issued := challenge["access_token"]
	require.False(t, issued, "MFA must complete before issuing a token")
	pair := call("POST", "mfa/verify", body{
		"mfa_session": field(challenge, "mfa_session"), "mfa_code": code(),
	}, "", 200)
	require.Equal(t, true, pair["mfa_verified"])

	// Take the reset token directly from the service. Never send mail or log credentials.
	reset, found, err := service.ForgotPassword(context.Background(), email)
	require.NoError(t, err)
	require.True(t, found)
	call("POST", "reset-password", body{"token": reset, "password": next}, "", 200)
	call("POST", "refresh", body{"refresh_token": field(pair, "refresh_token")}, "", 401)
	login(password, 401)
	require.Equal(t, true, login(next, 200)["mfa_required"])

	// A configuration typo on an existing installation cannot add another tenant.
	t.Setenv("AUTH_DEFAULT_TENANT", "missing-tenant")
	restarted := shared.SetupStandardAuth(gin.New().Group("/api/v1"), handle, quietLogger())
	require.False(t, restarted.Config().AllowRegistration)
	var count int
	require.NoError(t, db.QueryRow("SELECT count(*) FROM tenants").Scan(&count))
	require.Equal(t, 1, count)
}
