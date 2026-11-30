package database

import (
	"os"
	"strings"
	"testing"
)

func TestEnterpriseMigrationsAlignCoreOwnedTables(t *testing.T) {
	data, err := os.ReadFile("enterprise_database.go")
	if err != nil {
		t.Fatalf("read enterprise_database.go: %v", err)
	}
	src := string(data)

	required := []string{
		"ALTER TABLE cloud_accounts ADD COLUMN IF NOT EXISTS organization_id",
		"ALTER TABLE cloud_accounts ADD COLUMN IF NOT EXISTS credentials_encrypted",
		"ALTER TABLE cloud_accounts ADD COLUMN IF NOT EXISTS regions",
		"ALTER TABLE cloud_accounts ADD COLUMN IF NOT EXISTS services",
		"ALTER TABLE cloud_accounts ADD COLUMN IF NOT EXISTS last_scan_at",
		"ALTER TABLE quantum_attestations ADD COLUMN IF NOT EXISTS asset_id",
		"ALTER TABLE quantum_attestations ADD COLUMN IF NOT EXISTS quantum_provider",
		"ALTER TABLE quantum_attestations ADD COLUMN IF NOT EXISTS qubit_count",
		"ALTER TABLE quantum_attestations ADD COLUMN IF NOT EXISTS error_rate",
		"ALTER TABLE quantum_attestations ADD COLUMN IF NOT EXISTS attestation_data",
		"ALTER TABLE quantum_attestations ADD COLUMN IF NOT EXISTS expires_at",
		"ALTER TABLE compliance_controls ADD COLUMN IF NOT EXISTS tenant_id",
		"UPDATE compliance_controls SET tenant_id = f.tenant_id",
	}

	for _, statement := range required {
		if !strings.Contains(src, statement) {
			t.Errorf("enterprise migrations must contain %q", statement)
		}
	}
}
