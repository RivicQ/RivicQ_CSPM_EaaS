package enterprise

import (
	"testing"

	"github.com/rivic-q/cryptobom-saas/internal/auth"
)

func TestNormalizeAPIKeyRoleRejectsUnknownValues(t *testing.T) {
	role, err := normalizeAPIKeyRole("")
	if err != nil || role != auth.RoleViewer {
		t.Fatalf("empty role should default to viewer, got %q err=%v", role, err)
	}
	role, err = normalizeAPIKeyRole("ADMIN")
	if err != nil || role != auth.RoleAdmin {
		t.Fatalf("expected canonical admin, got %q err=%v", role, err)
	}
	if _, err := normalizeAPIKeyRole("superuser"); err == nil {
		t.Fatal("expected unknown role to be rejected")
	}
}

func TestValidateAPIKeyScopesRejectsInjection(t *testing.T) {
	scopes, err := validateAPIKeyScopes([]string{"assets:read", " assets:read ", "cbom:read"})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(scopes) != 2 {
		t.Fatalf("expected deduplicated scopes, got %#v", scopes)
	}
	if _, err := validateAPIKeyScopes([]string{"assets:read,admin"}); err == nil {
		t.Fatal("expected comma-injected scope to be rejected")
	}
}
