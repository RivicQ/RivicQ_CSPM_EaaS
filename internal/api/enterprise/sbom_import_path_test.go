package enterprise

import (
	"testing"

	"github.com/rivic-q/cryptobom-saas/internal/discovery"
	"github.com/stretchr/testify/require"
)

// The SBOM import reads a path the caller names, so it follows the scan allow-list.
func TestSBOMImportPathFollowsScanAllowList(t *testing.T) {
	root := t.TempDir()
	t.Setenv("RIVICQ_SCAN_ALLOW_LOCAL_PATHS", "")
	require.ErrorIs(t, discovery.PolicyFromEnv().ValidateTarget(root), discovery.ErrTargetBlocked)
	t.Setenv("RIVICQ_SCAN_ALLOW_LOCAL_PATHS", "true")
	t.Setenv("RIVICQ_SCAN_LOCAL_PATH_ROOTS", root)
	require.NoError(t, discovery.PolicyFromEnv().ValidateTarget(root))
	require.ErrorIs(t, discovery.PolicyFromEnv().ValidateTarget("/etc"), discovery.ErrTargetBlocked)
}
