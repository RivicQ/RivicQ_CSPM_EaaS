package middleware

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
)

const DefaultMaxBodyBytes int64 = 4 << 20

// BodyLimit bounds how much request body a handler may read. Upload routes that
// declare their own larger cap are skipped so a second, smaller limit does not
// silently truncate firmware or identity analysis payloads.
func BodyLimit(maxBytes int64) gin.HandlerFunc {
	return func(c *gin.Context) {
		if maxBytes <= 0 || hasUploadSpecificLimit(c.Request.URL.Path) {
			c.Next()
			return
		}
		if c.Request.ContentLength > maxBytes {
			c.AbortWithStatusJSON(http.StatusRequestEntityTooLarge, gin.H{
				"error": "request body too large",
			})
			return
		}
		if c.Request.Body != nil {
			c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxBytes)
		}
		c.Next()
	}
}

func hasUploadSpecificLimit(path string) bool {
	path = strings.TrimSuffix(path, "/")
	return strings.HasPrefix(path, "/api/v1/firmware/") ||
		strings.HasPrefix(path, "/api/v1/identity/")
}
