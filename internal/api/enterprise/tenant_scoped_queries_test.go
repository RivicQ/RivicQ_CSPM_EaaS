package enterprise

import (
	"os"
	"strings"
	"testing"
)

type tenantScopeCheck struct {
	file     string
	function string
	required []string
}

func TestIDScopedHandlersAreTenantScoped(t *testing.T) {
	checks := []tenantScopeCheck{
		{"../shared/handlers.go", "func ResolveSecurityEvent(", []string{"requestTenant(c)", "tenant_id = $2"}},
		{"multicloud.go", "func (h *MultiCloudHandler) UpdateCloudAccount(", []string{"jwtTenantOrAbort(c)", "tenant_id = $6", "RowsAffected()"}},
		{"multicloud.go", "func (h *MultiCloudHandler) DeleteCloudAccount(", []string{"jwtTenantOrAbort(c)", "tenant_id = $2", "RowsAffected()"}},
		{"cncf.go", "func (h *CNCFHandler) UpdateTool(", []string{"jwtTenantOrAbort(c)", "tenant_id = $5", "RowsAffected()"}},
		{"cncf.go", "func (h *CNCFHandler) DeleteTool(", []string{"jwtTenantOrAbort(c)", "tenant_id = $2", "RowsAffected()"}},
		{"quantum_attestation.go", "func (h *QuantumAttestationHandler) GetAttestation(", []string{"jwtTenantOrAbort(c)", "tenant_id = $2"}},
		{"terraform.go", "func (h *TerraformHandler) GetTerraformResource(", []string{"jwtTenantOrAbort(c)", "tenant_id = $2"}},
		{"compliance.go", "func (h *ComplianceHandler) ListControls(", []string{"tenantIDFor(c)", "framework_id = $1 AND tenant_id = $2"}},
	}

	for _, check := range checks {
		data, err := os.ReadFile(check.file)
		if err != nil {
			t.Fatalf("read %s: %v", check.file, err)
		}
		src := string(data)
		start := strings.Index(src, check.function)
		if start < 0 {
			t.Errorf("%s: function %q not found", check.file, check.function)
			continue
		}
		body := src[start:]
		if next := strings.Index(body, "\nfunc "); next >= 0 {
			body = body[:next]
		}
		for _, required := range check.required {
			if !strings.Contains(body, required) {
				t.Errorf("%s: %s must contain %q", check.file, check.function, required)
			}
		}
	}
}
