package authn

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestQueryTokenAllowedOnlyForScanStream(t *testing.T) {
	gin.SetMode(gin.TestMode)
	cases := []struct {
		method string
		path   string
		want   bool
	}{
		{http.MethodGet, "/api/v1/scans/abc/stream", true},
		{http.MethodGet, "/api/v1/scans/abc/stream/", true},
		{http.MethodGet, "/api/v1/scans", false},
		{http.MethodGet, "/api/v1/scans/abc", false},
		{http.MethodGet, "/api/v1/scans/abc/events", false},
		{http.MethodGet, "/api/v1/scans/a/b/stream", false},
		{http.MethodPost, "/api/v1/scans/abc/stream", false},
		{http.MethodGet, "/api/v1/assets?access_token=x", false},
	}
	for _, tc := range cases {
		c, _ := gin.CreateTestContext(httptest.NewRecorder())
		c.Request = httptest.NewRequest(tc.method, tc.path, nil)
		if got := queryTokenAllowed(c, "/api/v1"); got != tc.want {
			t.Errorf("%s %s: got %v, want %v", tc.method, tc.path, got, tc.want)
		}
	}
}

func TestRequestTokenIgnoresQueryOutsideStream(t *testing.T) {
	gin.SetMode(gin.TestMode)
	c, _ := gin.CreateTestContext(httptest.NewRecorder())
	c.Request = httptest.NewRequest(http.MethodGet, "/api/v1/assets?access_token=leaked", nil)
	if got := requestToken(c, "/api/v1"); got != "" {
		t.Fatalf("expected query token to be ignored, got %q", got)
	}

	c, _ = gin.CreateTestContext(httptest.NewRecorder())
	c.Request = httptest.NewRequest(http.MethodGet, "/api/v1/scans/abc/stream?access_token=stream-token", nil)
	if got := requestToken(c, "/api/v1"); got != "stream-token" {
		t.Fatalf("expected stream query token, got %q", got)
	}
}
