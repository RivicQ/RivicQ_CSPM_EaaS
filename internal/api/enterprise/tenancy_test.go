package enterprise

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestRequireTenantContextRejectsMissingAndIgnoresHeader(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.GET("/tenant", RequireTenantContext(), func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"tenant": tenantIDFor(c)})
	})

	req := httptest.NewRequest(http.MethodGet, "/tenant", nil)
	req.Header.Set("X-Tenant-ID", "tenant-from-header")
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("missing token tenant = %d, want 403", rec.Code)
	}

	r = gin.New()
	r.Use(func(c *gin.Context) {
		c.Set("tenant_id", "tenant-from-token")
		c.Next()
	})
	r.GET("/tenant", RequireTenantContext(), func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"tenant": tenantIDFor(c)})
	})
	req = httptest.NewRequest(http.MethodGet, "/tenant", nil)
	req.Header.Set("X-Tenant-ID", "tenant-from-header")
	rec = httptest.NewRecorder()
	r.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("token tenant = %d, want 200", rec.Code)
	}
	if got := rec.Body.String(); got != `{"tenant":"tenant-from-token"}` {
		t.Fatalf("header overrode token tenant: %s", got)
	}
}
