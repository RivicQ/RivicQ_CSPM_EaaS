package server

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// CVE-2026-160081: a crafted X-Forwarded-Prefix must not turn a trailing slash
// into a redirect to another host.
func TestTrailingSlashNeverRedirectsFromForwardedPrefix(t *testing.T) {
	t.Setenv("DATABASE_URL", "")
	t.Setenv("RIVICQ_ALLOW_DEMO_MODE", "1")
	t.Setenv("AUTH_JWT_SECRET", strings.Repeat("t", 48))
	s := New()
	s.RegisterRoutes()
	for _, path := range []string{"/edition/", "/healthz/"} {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		req.Header.Set("X-Forwarded-Prefix", "!")
		rec := httptest.NewRecorder()
		s.Engine.ServeHTTP(rec, req)
		if loc := rec.Header().Get("Location"); loc != "" || rec.Code != http.StatusNotFound {
			t.Errorf("%s: got status %d, Location %q; want 404 without a redirect", path, rec.Code, loc)
		}
	}
}
