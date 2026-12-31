package shared

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/sirupsen/logrus"
)

func TestDashboardRoutesNeverSimulateInProduction(t *testing.T) {
	gin.SetMode(gin.TestMode)
	t.Setenv("CRYPTOBOM_ENV", "production")
	t.Setenv("DEMO_MODE", "")
	r := gin.New()
	SetupDashboardDemoRoutes(&r.RouterGroup, logrus.New())
	for _, route := range []struct{ method, path string }{
		{"GET", "/inventory/assets"}, {"GET", "/inventory/summary"}, {"GET", "/inventory/crypto"},
		{"GET", "/cloud/resources/summary"}, {"GET", "/cloud/accounts"}, {"GET", "/compliance/dashboard"},
		{"POST", "/analytics/insights"}, {"GET", "/analytics/reports"},
	} {
		w := httptest.NewRecorder()
		r.ServeHTTP(w, httptest.NewRequest(route.method, route.path, nil))
		body := w.Body.String()
		if w.Code != http.StatusOK || strings.Contains(body, "simulat") || strings.Contains(body, "asset-1") {
			t.Errorf("%s = %d %s", route.path, w.Code, body)
		}
	}
}
