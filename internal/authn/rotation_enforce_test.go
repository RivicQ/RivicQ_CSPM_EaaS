package authn

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
)

func rotationTestRouter(t *testing.T, svc *Service) *gin.Engine {
	t.Helper()
	gin.SetMode(gin.TestMode)
	r := gin.New()
	api := r.Group("/api/v1")
	api.Use(svc.EnforceAuth())
	api.GET("/data", func(c *gin.Context) { c.JSON(http.StatusOK, gin.H{"ok": true}) })
	api.GET("/auth/me", func(c *gin.Context) { c.JSON(http.StatusOK, gin.H{"ok": true}) })
	api.POST("/auth/change-password", func(c *gin.Context) { c.JSON(http.StatusOK, gin.H{"ok": true}) })
	return r
}

func TestForcedPasswordRotationBlocksDataPlane(t *testing.T) {
	svc, store, _ := newTestService(t, func(c *Config) {
		c.ForceBootstrapPasswordChange = true
	})
	ctx := context.Background()
	if err := svc.SeedBootstrap(ctx); err != nil {
		t.Fatal(err)
	}
	res, err := svc.Login(ctx, "admin@rivicq.local", "BootstrapPass123!", "", "", "")
	if err != nil {
		t.Fatal(err)
	}
	router := rotationTestRouter(t, svc)

	blocked := httptest.NewRequest(http.MethodGet, "/api/v1/data", nil)
	blocked.Header.Set("Authorization", "Bearer "+res.AccessToken)
	blockedRec := httptest.NewRecorder()
	router.ServeHTTP(blockedRec, blocked)
	if blockedRec.Code != http.StatusForbidden {
		t.Fatalf("data route status = %d, want 403", blockedRec.Code)
	}

	allowed := httptest.NewRequest(http.MethodPost, "/api/v1/auth/change-password", nil)
	allowed.Header.Set("Authorization", "Bearer "+res.AccessToken)
	allowedRec := httptest.NewRecorder()
	router.ServeHTTP(allowedRec, allowed)
	if allowedRec.Code != http.StatusOK {
		t.Fatalf("change-password status = %d, want 200", allowedRec.Code)
	}

	u, err := store.GetUserByEmail(ctx, "admin@rivicq.local")
	if err != nil {
		t.Fatal(err)
	}
	if err := svc.ChangePassword(ctx, u.ID, "BootstrapPass123!", "Pilot-Operator-Passphrase-42!"); err != nil {
		t.Fatal(err)
	}
	res, err = svc.Login(ctx, "admin@rivicq.local", "Pilot-Operator-Passphrase-42!", "", "", "")
	if err != nil {
		t.Fatal(err)
	}
	unblocked := httptest.NewRequest(http.MethodGet, "/api/v1/data", nil)
	unblocked.Header.Set("Authorization", "Bearer "+res.AccessToken)
	unblockedRec := httptest.NewRecorder()
	router.ServeHTTP(unblockedRec, unblocked)
	if unblockedRec.Code != http.StatusOK {
		t.Fatalf("post-change data route status = %d, want 200", unblockedRec.Code)
	}
}

func TestForcedPasswordRotationSurvivesServiceRestart(t *testing.T) {
	svc, store, _ := newTestService(t, func(c *Config) {
		c.ForceBootstrapPasswordChange = true
	})
	ctx := context.Background()
	if err := svc.SeedBootstrap(ctx); err != nil {
		t.Fatal(err)
	}
	restarted, err := NewService(svc.cfg, store)
	if err != nil {
		t.Fatal(err)
	}
	u, err := restarted.LookupByEmail(ctx, "admin@rivicq.local")
	if err != nil {
		t.Fatal(err)
	}
	if !u.MustChangePassword {
		t.Fatal("forced-rotation state must survive service restart")
	}
}
