package tests

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/sirupsen/logrus"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/rivic-q/cryptobom-saas/internal/api/oss"
	"github.com/rivic-q/cryptobom-saas/internal/config"
	"github.com/rivic-q/cryptobom-saas/internal/database"
	"github.com/rivic-q/cryptobom-saas/internal/discovery"
)

// testBootstrapPassword satisfies the bootstrap policy: RivicQ ships no default
// password, so tests must supply one explicitly.
const (
	testBootstrapPassword = "Rivicq-Test-Bootstrap-P4ss!"
	testBootstrapEmail    = "scanner-flow@example.com"
)

// scannerTestRouter builds an OSS router and returns it with a valid access
// token. The API group is deny-by-default, so every data-plane call must
// present a bearer token.
func scannerTestRouter(t *testing.T) (*gin.Engine, string) {
	t.Helper()
	gin.SetMode(gin.TestMode)
	t.Setenv("AUTH_BOOTSTRAP_EMAIL", testBootstrapEmail)
	t.Setenv("AUTH_BOOTSTRAP_PASSWORD", testBootstrapPassword)
	t.Setenv("JWT_SECRET", scanTenantSecret)
	t.Setenv("RIVICQ_SCAN_ALLOW_PRIVATE_NETS", "true")
	discovery.GetScanManager().SetPolicy(discovery.TargetPolicy{AllowPrivateNetworks: true})
	router := gin.New()
	group := router.Group("/api/v1")
	logger := logrus.New()
	logger.SetLevel(logrus.FatalLevel)
	svc := oss.SetupRoutes(group, &database.DB{}, logger, &config.OSSConfig{})

	resp, err := svc.Login(context.Background(), testBootstrapEmail, testBootstrapPassword, "oss", "go-tests", "127.0.0.1")
	require.NoError(t, err, "bootstrap admin must be able to log in")
	return router, resp.AccessToken
}

func TestScannerFlowAcceptsAndReturnsStatus(t *testing.T) {
	router, token := scannerTestRouter(t)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()

	payload := map[string]string{"target": srv.URL}
	body, err := json.Marshal(payload)
	require.NoError(t, err)

	req := httptest.NewRequest(http.MethodPost, "/api/v1/scans", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+token)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusAccepted, w.Code)

	var response map[string]any
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &response))
	assert.Equal(t, "accepted", response["status"])
	assert.Equal(t, srv.URL, response["target"])
	assert.NotEmpty(t, response["scan_id"])

	scanID, ok := response["scan_id"].(string)
	require.True(t, ok)

	// Scanning runs asynchronously over the network, so poll for a terminal
	// state instead of asserting completion on the first response.
	deadline := time.Now().Add(10 * time.Second)
	var status map[string]any
	for time.Now().Before(deadline) {
		statusReq := httptest.NewRequest(http.MethodGet, "/api/v1/scans/"+scanID, nil)
		statusReq.Header.Set("Authorization", "Bearer "+token)
		statusRec := httptest.NewRecorder()
		router.ServeHTTP(statusRec, statusReq)

		assert.Equal(t, http.StatusOK, statusRec.Code)

		require.NoError(t, json.Unmarshal(statusRec.Body.Bytes(), &status))
		assert.Equal(t, scanID, status["scan_id"])

		if s, _ := status["status"].(string); s == "completed" || s == "failed" {
			break
		}
		time.Sleep(100 * time.Millisecond)
	}

	assert.Equal(t, "completed", status["status"])
	assert.Equal(t, float64(100), status["progress"])
}

func TestScannerFlowRejectsEmptyTarget(t *testing.T) {
	router, token := scannerTestRouter(t)

	payload := map[string]string{"target": "   "}
	body, err := json.Marshal(payload)
	require.NoError(t, err)

	req := httptest.NewRequest(http.MethodPost, "/api/v1/scans", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+token)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
	assert.Contains(t, w.Body.String(), "target is required")
}

// TestScannerFlowRequiresAuthentication pins the deny-by-default boundary: an
// anonymous request must not reach the scan handler.
func TestScannerFlowRequiresAuthentication(t *testing.T) {
	router, _ := scannerTestRouter(t)

	body, err := json.Marshal(map[string]string{"target": "127.0.0.1"})
	require.NoError(t, err)

	req := httptest.NewRequest(http.MethodPost, "/api/v1/scans", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusUnauthorized, w.Code)
	assert.Contains(t, w.Body.String(), "authentication_required")

	// A garbage token must be rejected rather than treated as anonymous.
	req = httptest.NewRequest(http.MethodPost, "/api/v1/scans", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer not-a-real-token")
	w = httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusUnauthorized, w.Code)
	assert.Contains(t, w.Body.String(), "invalid_token")
}
