//go:build integration

package enterprise

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/rivic-q/cryptobom-saas/internal/database"
	"github.com/sirupsen/logrus"
)

func cloudCNCFTestRouter(edb *database.EnterpriseDB) *gin.Engine {
	gin.SetMode(gin.TestMode)
	logger := logrus.New()
	logger.SetLevel(logrus.ErrorLevel)

	multicloud := NewMultiCloudHandler(edb, logger)
	cncf := NewCNCFHandler(edb, logger)

	r := gin.New()
	api := r.Group("/api/v1", func(c *gin.Context) {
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
	multicloud.SetupRoutes(api)
	cncf.SetupRoutes(api)
	return r
}

func doJSON(t *testing.T, r http.Handler, method, path, tenant, role, body string) *httptest.ResponseRecorder {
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

func TestIntegrationMultiCloudAccountColumnsAndTenancy(t *testing.T) {
	edb := integrationTestDB(t)
	r := cloudCNCFTestRouter(edb)

	createBody := `{"provider":"aws","account_id":"111122223333","account_name":"Preview AWS","organization_id":"o-preview","regions":["us-east-1","eu-west-1"],"services":["ec2","s3"]}`
	rec := doJSON(t, r, http.MethodPost, "/api/v1/cloud/accounts", "tenant-a", "admin", createBody)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create status = %d, body = %s", rec.Code, rec.Body.String())
	}
	var created CloudAccount
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatalf("decode created account: %v", err)
	}
	if created.ID.String() == "" {
		t.Fatal("created account has no id")
	}

	rec = doJSON(t, r, http.MethodGet, "/api/v1/cloud/accounts", "tenant-a", "admin", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("list status = %d, body = %s", rec.Code, rec.Body.String())
	}
	var listed struct {
		Accounts []CloudAccount `json:"accounts"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &listed); err != nil {
		t.Fatalf("decode accounts: %v", err)
	}
	if len(listed.Accounts) != 1 {
		t.Fatalf("accounts = %d, want 1", len(listed.Accounts))
	}
	got := listed.Accounts[0]
	if len(got.Regions) != 2 || got.Regions[0] != "us-east-1" || got.Regions[1] != "eu-west-1" {
		t.Fatalf("regions round-trip = %#v", got.Regions)
	}
	if len(got.Services) != 2 || got.Services[0] != "ec2" || got.Services[1] != "s3" {
		t.Fatalf("services round-trip = %#v", got.Services)
	}
	if got.OrganizationID != "o-preview" {
		t.Fatalf("organization_id = %q", got.OrganizationID)
	}

	rec = doJSON(t, r, http.MethodGet, "/api/v1/cloud/accounts", "tenant-b", "admin", "")
	listed.Accounts = nil
	if err := json.Unmarshal(rec.Body.Bytes(), &listed); err != nil {
		t.Fatalf("decode tenant-b accounts: %v", err)
	}
	if len(listed.Accounts) != 0 {
		t.Fatalf("tenant-b sees %d accounts", len(listed.Accounts))
	}

	updateBody := `{"account_name":"Renamed","regions":["ap-south-1"],"status":"paused"}`
	rec = doJSON(t, r, http.MethodPut, "/api/v1/cloud/accounts/"+created.ID.String(), "tenant-b", "admin", updateBody)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("cross-tenant update status = %d, body = %s", rec.Code, rec.Body.String())
	}
	rec = doJSON(t, r, http.MethodDelete, "/api/v1/cloud/accounts/"+created.ID.String(), "tenant-b", "admin", "")
	if rec.Code != http.StatusNotFound {
		t.Fatalf("cross-tenant delete status = %d, body = %s", rec.Code, rec.Body.String())
	}

	rec = doJSON(t, r, http.MethodPut, "/api/v1/cloud/accounts/"+created.ID.String(), "tenant-a", "admin", updateBody)
	if rec.Code != http.StatusOK {
		t.Fatalf("update status = %d, body = %s", rec.Code, rec.Body.String())
	}
	rec = doJSON(t, r, http.MethodGet, "/api/v1/cloud/accounts", "tenant-a", "admin", "")
	listed.Accounts = nil
	if err := json.Unmarshal(rec.Body.Bytes(), &listed); err != nil {
		t.Fatalf("decode updated accounts: %v", err)
	}
	if len(listed.Accounts) != 1 || listed.Accounts[0].AccountName != "Renamed" ||
		len(listed.Accounts[0].Regions) != 1 || listed.Accounts[0].Regions[0] != "ap-south-1" {
		t.Fatalf("updated account = %#v", listed.Accounts)
	}
	if listed.Accounts[0].Services == nil || len(listed.Accounts[0].Services) != 2 {
		t.Fatalf("services after empty update = %#v", listed.Accounts[0].Services)
	}

	rec = doJSON(t, r, http.MethodDelete, "/api/v1/cloud/accounts/"+created.ID.String(), "tenant-a", "admin", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("delete status = %d, body = %s", rec.Code, rec.Body.String())
	}
}

func TestIntegrationCNCFToolsSchemaAndTenancy(t *testing.T) {
	edb := integrationTestDB(t)
	r := cloudCNCFTestRouter(edb)

	createBody := `{"tool_name":"Prometheus","tool_type":"monitoring","version":"2.50","endpoint":"https://prom.preview.invalid","configuration":{"scrape":"30s"}}`
	rec := doJSON(t, r, http.MethodPost, "/api/v1/cncf/tools", "tenant-a", "admin", createBody)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create status = %d, body = %s", rec.Code, rec.Body.String())
	}
	var created CNCFPlugin
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatalf("decode created tool: %v", err)
	}
	if created.ID.String() == "" {
		t.Fatal("created tool has no id")
	}

	rec = doJSON(t, r, http.MethodGet, "/api/v1/cncf/tools", "tenant-a", "admin", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("list status = %d, body = %s", rec.Code, rec.Body.String())
	}
	if !strings.Contains(rec.Body.String(), `"tools":[`) {
		t.Fatalf("tools list is not an array: %s", rec.Body.String())
	}
	var listed struct {
		Tools []CNCFPlugin `json:"tools"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &listed); err != nil {
		t.Fatalf("decode tools: %v", err)
	}
	if len(listed.Tools) != 1 || listed.Tools[0].ToolName != "Prometheus" || listed.Tools[0].LastHealthCheck != nil {
		t.Fatalf("listed tools = %#v", listed.Tools)
	}

	rec = doJSON(t, r, http.MethodPut, "/api/v1/cncf/tools/"+created.ID.String(), "tenant-b", "admin", `{"status":"paused"}`)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("cross-tenant update status = %d, body = %s", rec.Code, rec.Body.String())
	}
	rec = doJSON(t, r, http.MethodDelete, "/api/v1/cncf/tools/"+created.ID.String(), "tenant-b", "admin", "")
	if rec.Code != http.StatusNotFound {
		t.Fatalf("cross-tenant delete status = %d, body = %s", rec.Code, rec.Body.String())
	}

	rec = doJSON(t, r, http.MethodPut, "/api/v1/cncf/tools/"+created.ID.String(), "tenant-a", "admin", `{"status":"paused","version":"2.51"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("update status = %d, body = %s", rec.Code, rec.Body.String())
	}
	rec = doJSON(t, r, http.MethodDelete, "/api/v1/cncf/tools/"+created.ID.String(), "tenant-a", "admin", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("delete status = %d, body = %s", rec.Code, rec.Body.String())
	}
	rec = doJSON(t, r, http.MethodGet, "/api/v1/cncf/tools", "tenant-a", "admin", "")
	if err := json.Unmarshal(rec.Body.Bytes(), &listed); err != nil {
		t.Fatalf("decode empty tools: %v", err)
	}
	if len(listed.Tools) != 0 {
		t.Fatalf("tools after delete = %d", len(listed.Tools))
	}
}
