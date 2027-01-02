package enterprise

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/rivic-q/cryptobom-saas/internal/cloudposture"
	"github.com/rivic-q/cryptobom-saas/internal/database"
)

const (
	providerAWS    = "aws"
	postureRunType = "cloud_posture"

	// awsScanTimeout leaves the sync handler time to store the report. Services
	// not read by then are reported as failed checks.
	awsScanTimeout = 100 * time.Second
)

// Seams for tests; production calls AWS.
var (
	awsPostureScan   = cloudposture.ScanAWS
	awsPostureVerify = cloudposture.VerifyAWS
	awsServerAccount = cloudposture.ServerAWSAccount
)

type awsCredentials struct {
	AccessKeyID     string `json:"access_key_id,omitempty"`
	SecretAccessKey string `json:"secret_access_key,omitempty"`
}

// awsExternalID is fixed per tenant and never taken from a request. Otherwise
// one tenant could enter another tenant's role and external ID and read that
// account through this server.
func awsExternalID(tenantID string) string {
	sum := sha256.Sum256([]byte("rivicq.aws.external-id.v1:" + tenantID))
	return "rivicq-" + hex.EncodeToString(sum[:16])
}

func prepareAWS(f connectorFields, name string) (*normalizedConnector, error) {
	creds := &awsCredentials{
		AccessKeyID:     strings.TrimSpace(f.AccessKeyID),
		SecretAccessKey: strings.TrimSpace(f.SecretAccessKey),
	}
	roleARN := strings.TrimSpace(f.RoleARN)
	if roleARN == "" && creds.AccessKeyID == "" {
		// Never fall back to the server's own AWS identity.
		return nil, errors.New("access_key_id and secret_access_key, or role_arn, are required")
	}
	regions, err := cloudposture.NormalizeRegions(f.Regions)
	if err != nil {
		return nil, err
	}
	if err := (cloudposture.AWSConfig{
		RoleARN: roleARN, ExternalID: "set-per-tenant",
		AccessKeyID: creds.AccessKeyID, SecretAccessKey: creds.SecretAccessKey,
	}).Validate(); err != nil {
		return nil, err
	}
	hint := "IAM role"
	if creds.AccessKeyID != "" {
		hint = maskHint(creds.AccessKeyID)
	}
	return &normalizedConnector{
		Provider:    providerAWS,
		Name:        name,
		Environment: "private",
		Config:      integrationSettings{RoleARN: roleARN, Regions: regions},
		Credentials: creds,
		Hint:        hint,
		Status:      normalizeConnectorStatus(f.Status),
	}, nil
}

// patchAWS merges an update. Entering one kind of access replaces the other, so
// a connector never holds both.
func patchAWS(f *connectorFields, stored awsCredentials, patch connectorUpdateRequest) {
	f.AccessKeyID, f.SecretAccessKey = stored.AccessKeyID, stored.SecretAccessKey
	if v := patch.Regions; v != nil {
		f.Regions = *v
	}
	role := patch.RoleARN != nil && strings.TrimSpace(*patch.RoleARN) != ""
	key := patch.AccessKeyID != nil && strings.TrimSpace(*patch.AccessKeyID) != ""
	if role {
		f.RoleARN = *patch.RoleARN
		f.AccessKeyID, f.SecretAccessKey = "", ""
	}
	if key {
		if *patch.AccessKeyID != stored.AccessKeyID {
			f.SecretAccessKey = ""
		}
		f.AccessKeyID = *patch.AccessKeyID
		if !role {
			f.RoleARN = ""
		}
	}
	if v := patch.SecretAccessKey; v != nil && strings.TrimSpace(*v) != "" {
		f.SecretAccessKey = *v
	}
	if f.AccessKeyID == "" {
		f.SecretAccessKey = "" // never keep a secret beside a role
	}
}

func (h *IntegrationHandler) awsConfig(row *connectorRow, settings integrationSettings) (cloudposture.AWSConfig, error) {
	var creds awsCredentials
	if err := h.decryptCredentials(row, &creds); err != nil {
		return cloudposture.AWSConfig{}, errors.New("stored credentials cannot be decrypted with the configured key")
	}
	if creds.AccessKeyID == "" && settings.RoleARN == "" {
		return cloudposture.AWSConfig{}, errors.New("connector has no AWS access configured")
	}
	return cloudposture.AWSConfig{
		RoleARN:         settings.RoleARN,
		ExternalID:      awsExternalID(row.TenantID),
		AccessKeyID:     creds.AccessKeyID,
		SecretAccessKey: creds.SecretAccessKey,
		Regions:         settings.Regions,
	}, nil
}

func (h *IntegrationHandler) verifyAWS(ctx context.Context, row *connectorRow, settings integrationSettings) (string, error) {
	cfg, err := h.awsConfig(row, settings)
	if err != nil {
		return "", err
	}
	return awsPostureVerify(ctx, cfg)
}

// scanAWS runs the scan and stores the report. When nothing could be read it
// returns an error and keeps the previous report, because an empty one would
// look like a clean account.
func (h *IntegrationHandler) scanAWS(ctx context.Context, row *connectorRow, settings integrationSettings) (*cloudposture.Report, error) {
	cfg, err := h.awsConfig(row, settings)
	if err != nil {
		return nil, err
	}
	scanCtx, cancel := context.WithTimeout(ctx, awsScanTimeout)
	defer cancel()
	report, err := awsPostureScan(scanCtx, cfg)
	if err != nil {
		return nil, err
	}
	if !report.Readable() {
		first := ""
		if len(report.Checks) > 0 {
			first = ": " + report.Checks[0].Message
		}
		return nil, fmt.Errorf("connected to AWS account %s, but no service could be read. Check that the read-only policy is attached%s", report.Account, first)
	}
	raw, err := json.Marshal(report)
	if err != nil {
		return nil, err
	}
	if _, err := h.db.ExecContext(ctx, `
		INSERT INTO cloud_posture_reports (connector_id, tenant_id, provider, account_id, report, completed_at)
		VALUES ($1, $2, $3, $4, $5, $6)
		ON CONFLICT (connector_id) DO UPDATE
		SET provider = EXCLUDED.provider, account_id = EXCLUDED.account_id,
		    report = EXCLUDED.report, completed_at = EXCLUDED.completed_at`,
		row.ID, row.TenantID, report.Provider, report.Account, raw, report.CompletedAt); err != nil {
		if h.logger != nil {
			h.logger.WithError(err).Error("store cloud posture report failed")
		}
		return nil, errors.New("the scan finished but its report could not be stored")
	}
	return report, nil
}

// GetPostureReport returns the latest stored scan report of a connector.
func (h *IntegrationHandler) GetPostureReport(c *gin.Context) {
	if !abortIfNoDB(c, h.db) {
		return
	}
	tenantID, ok := jwtTenantOrAbort(c)
	if !ok {
		return
	}
	id := c.Param("id")
	if !isUUID(id) {
		integrationFail(c, http.StatusNotFound, "connector_not_found", "Connector not found.")
		return
	}
	var raw []byte
	err := h.db.QueryRowContext(c.Request.Context(),
		`SELECT report FROM cloud_posture_reports WHERE connector_id = $1 AND tenant_id = $2`, id, tenantID).Scan(&raw)
	if errors.Is(err, sql.ErrNoRows) {
		integrationFail(c, http.StatusNotFound, "report_not_found", "This connector has no scan report yet.")
		return
	}
	if err != nil {
		integrationFail(c, http.StatusInternalServerError, "report_query_failed", "Failed to load the scan report.")
		return
	}
	c.JSON(http.StatusOK, gin.H{"report": json.RawMessage(raw)})
}

// GetAWSSetup returns what a customer needs to grant read-only access: the IAM
// policy, and the trust policy when this server can assume roles.
func (h *IntegrationHandler) GetAWSSetup(c *gin.Context) {
	tenantID, ok := jwtTenantOrAbort(c)
	if !ok {
		return
	}
	resp := gin.H{
		"policy":         json.RawMessage(cloudposture.AWSReadOnlyPolicy),
		"external_id":    awsExternalID(tenantID),
		"role_supported": false,
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 5*time.Second)
	defer cancel()
	if account, err := awsServerAccount(ctx); err == nil {
		resp["role_supported"] = true
		resp["trust_policy"] = gin.H{
			"Version": "2012-10-17",
			"Statement": []gin.H{{
				"Effect":    "Allow",
				"Principal": gin.H{"AWS": "arn:aws:iam::" + account + ":root"},
				"Action":    "sts:AssumeRole",
				"Condition": gin.H{"StringEquals": gin.H{"sts:ExternalId": awsExternalID(tenantID)}},
			}},
		}
	}
	c.JSON(http.StatusOK, resp)
}

type postureTotals struct {
	Accounts, Scanned, Partial, Resources int
	High, Medium, Low                     int
	ByProvider, ByService                 map[string]int
}

// loadPostureTotals adds up the tenant's latest reports. Two connectors to the
// same account count once, using the newer report.
func loadPostureTotals(ctx context.Context, db *database.EnterpriseDB, tenantID string) (*postureTotals, error) {
	t := &postureTotals{ByProvider: map[string]int{}, ByService: map[string]int{}}
	if err := db.QueryRowContext(ctx, `
		SELECT COUNT(*) FROM (
			SELECT provider, account_id FROM cloud_accounts WHERE tenant_id = $1
			UNION
			SELECT provider, account_id FROM cloud_posture_reports WHERE tenant_id = $1
		) accounts`, tenantID).Scan(&t.Accounts); err != nil {
		return nil, err
	}
	rows, err := db.QueryContext(ctx, `
		SELECT DISTINCT ON (provider, account_id) report
		FROM cloud_posture_reports WHERE tenant_id = $1
		ORDER BY provider, account_id, completed_at DESC`, tenantID)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	for rows.Next() {
		var raw []byte
		if err := rows.Scan(&raw); err != nil {
			return nil, err
		}
		var r cloudposture.Report
		if err := json.Unmarshal(raw, &r); err != nil {
			return nil, err
		}
		t.Scanned++
		if r.Status != cloudposture.StatusComplete {
			t.Partial++
		}
		t.Resources += r.Summary.Assets
		t.High += r.Summary.High
		t.Medium += r.Summary.Medium
		t.Low += r.Summary.Low
		t.ByProvider[r.Provider] += r.Summary.Assets
		for _, a := range r.Assets {
			t.ByService[a.Type]++
		}
	}
	return t, rows.Err()
}
