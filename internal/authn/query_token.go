package authn

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/rivic-q/cryptobom-saas/internal/auth"
)

// queryTokenAllowed permits a bearer token in the query string only for the
// scan progress stream, where browser EventSource cannot set an Authorization
// header. Everywhere else a token in the URL is a leak into access logs,
// proxies, and browser history.
func queryTokenAllowed(c *gin.Context, prefix string) bool {
	if c.Request.Method != http.MethodGet {
		return false
	}
	if prefix == "" {
		prefix = auth.APIPrefix
	}
	path := strings.TrimSuffix(c.Request.URL.Path, "/")
	base := strings.TrimSuffix(prefix, "/") + "/scans/"
	if !strings.HasPrefix(path, base) || !strings.HasSuffix(path, "/stream") {
		return false
	}
	id := strings.TrimSuffix(strings.TrimPrefix(path, base), "/stream")
	return id != "" && !strings.Contains(id, "/")
}

func requestToken(c *gin.Context, prefix string) string {
	if raw := bearerToken(c.GetHeader("Authorization")); raw != "" {
		return raw
	}
	if queryTokenAllowed(c, prefix) {
		return strings.TrimSpace(c.Query("access_token"))
	}
	return ""
}
