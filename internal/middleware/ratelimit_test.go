package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
)

func TestRateLimiterRecoversWhileClientKeepsPolling(t *testing.T) {
	rl := &RateLimiter{visitors: map[string]*visitor{}, limit: 1, window: 60 * time.Millisecond}
	if !rl.Allow("ip") || rl.Allow("ip") {
		t.Fatal("want the first request allowed and the second blocked")
	}
	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		time.Sleep(20 * time.Millisecond)
		if rl.Allow("ip") {
			return
		}
	}
	t.Fatal("a polling client never recovered")
}

func TestPreflightDoesNotSpendQuota(t *testing.T) {
	gin.SetMode(gin.TestMode)
	t.Setenv("CRYPTOBOM_RATE_LIMIT", "2")
	r := gin.New()
	Setup(r, nil, nil, nil)
	r.GET("/x", func(c *gin.Context) { c.Status(http.StatusOK) })
	do := func(method string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, "/x", nil)
		req.Header.Set("Origin", "https://rivicq.github.io")
		req.Header.Set("Access-Control-Request-Method", "GET")
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		return w
	}
	for i := 0; i < 5; i++ {
		do(http.MethodOptions)
	}
	if got := do(http.MethodGet).Code; got != http.StatusOK {
		t.Fatalf("GET after preflights = %d, want 200", got)
	}
	do(http.MethodGet)
	w := do(http.MethodGet)
	if w.Code != http.StatusTooManyRequests || w.Header().Get("Access-Control-Allow-Origin") == "" {
		t.Fatalf("limited response = %d, headers %v; want 429 with CORS headers", w.Code, w.Header())
	}
}
