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
	"github.com/google/uuid"
	"github.com/rivic-q/cryptobom-saas/internal/api/shared"
	"github.com/rivic-q/cryptobom-saas/internal/auth"
	"github.com/rivic-q/cryptobom-saas/internal/cloudposture"
	"github.com/rivic-q/cryptobom-saas/internal/connectors"
	"github.com/rivic-q/cryptobom-saas/internal/database"
	"github.com/rivic-q/cryptobom-saas/internal/ibmconnectors"
	"github.com/rivic-q/cryptobom-saas/internal/vanta"
	"github.com/sirupsen/logrus"
)

// IntegrationHandler owns the tenant-scoped connector registry and the
// outbound sync adapters. Credentials are sealed at rest and never returned by
// any endpoint.
type IntegrationHandler struct {
	db        *database.EnterpriseDB
	logger    *logrus.Logger
	keyLoader func() ([]byte, error)
}

// integrationFindingsSource is the seam between the connector sync and the
// tenant's real scan findings. Tests replace it with fixture findings; the
// default is the tenant-scoped production source.
var integrationFindingsSource = shared.TenantConnectorFindings

func NewIntegrationHandler(db *database.EnterpriseDB, logger *logrus.Logger) *IntegrationHandler {
	return &IntegrationHandler{
		db:        db,
		logger:    logger,
		keyLoader: connectors.EncryptionKeyFromEnv,
	}
}

func (h *IntegrationHandler) SetupRoutes(router *gin.RouterGroup, authMW gin.HandlerFunc) {
	g := router.Group("/integrations")
	g.Use(authMW)
	{
		g.GET("/catalog", h.ListIntegrationCatalog)
		g.GET("/summary", h.GetIntegrationSummary)
		g.GET("/aws/setup", h.GetAWSSetup)

		g.GET("/connectors", h.ListIntegrationConnectors)
		g.POST("/connectors", auth.RequireRole("admin"), h.CreateIntegrationConnector)
		g.GET("/connectors/:id", h.GetIntegrationConnector)
		g.PATCH("/connectors/:id", auth.RequireRole("admin"), h.UpdateIntegrationConnector)
		g.DELETE("/connectors/:id", auth.RequireRole("admin"), h.DeleteIntegrationConnector)
		g.POST("/connectors/:id/test", auth.RequireRole("operator"), h.TestIntegrationConnector)
		g.POST("/connectors/:id/sync", auth.RequireRole("operator"), h.SyncIntegrationConnector)
		g.GET("/connectors/:id/runs", h.ListIntegrationSyncRuns)
		g.GET("/connectors/:id/report", h.GetPostureReport)
		g.POST("/connectors/:id/oauth/exchange", auth.RequireRole("admin"), h.ExchangeIntegrationOAuthCode)
	}
}

const connectorColumns = `id, tenant_id, provider, name, environment, base_url, config,
	credential_ciphertext, credential_hint, oauth_authorized, status,
	last_test_at, last_test_status, last_test_message,
	last_sync_at, last_sync_status, last_sync_error,
	token_expires_at, created_by, created_at, updated_at`

type connectorRow struct {
	ID              string
	TenantID        string
	Provider        string
	Name            string
	Environment     string
	BaseURL         string
	ConfigRaw       []byte
	Ciphertext      string
	Hint            string
	OAuthAuthorized bool
	Status          string
	LastTestAt      *time.Time
	LastTestStatus  string
	LastTestMessage string
	LastSyncAt      *time.Time
	LastSyncStatus  string
	LastSyncError   string
	TokenExpiresAt  *time.Time
	CreatedBy       string
	CreatedAt       time.Time
	UpdatedAt       time.Time
}

func scanConnectorRow(row interface{ Scan(dest ...any) error }) (*connectorRow, error) {
	var r connectorRow
	err := row.Scan(
		&r.ID, &r.TenantID, &r.Provider, &r.Name, &r.Environment, &r.BaseURL, &r.ConfigRaw,
		&r.Ciphertext, &r.Hint, &r.OAuthAuthorized, &r.Status,
		&r.LastTestAt, &r.LastTestStatus, &r.LastTestMessage,
		&r.LastSyncAt, &r.LastSyncStatus, &r.LastSyncError,
		&r.TokenExpiresAt, &r.CreatedBy, &r.CreatedAt, &r.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &r, nil
}

type integrationConnectorView struct {
	ID              string         `json:"id"`
	Provider        string         `json:"provider"`
	ProviderName    string         `json:"provider_name,omitempty"`
	Name            string         `json:"name"`
	Environment     string         `json:"environment"`
	BaseURL         string         `json:"base_url"`
	Config          map[string]any `json:"config"`
	Status          string         `json:"status"`
	CredentialSet   bool           `json:"credential_set"`
	CredentialHint  string         `json:"credential_hint,omitempty"`
	OAuthAuthorized bool           `json:"oauth_authorized"`
	LastTestAt      *time.Time     `json:"last_test_at,omitempty"`
	LastTestStatus  string         `json:"last_test_status,omitempty"`
	LastTestMessage string         `json:"last_test_message,omitempty"`
	LastSyncAt      *time.Time     `json:"last_sync_at,omitempty"`
	LastSyncStatus  string         `json:"last_sync_status,omitempty"`
	LastSyncError   string         `json:"last_sync_error,omitempty"`
	TokenExpiresAt  *time.Time     `json:"token_expires_at,omitempty"`
	CreatedBy       string         `json:"created_by,omitempty"`
	CreatedAt       time.Time      `json:"created_at"`
	UpdatedAt       time.Time      `json:"updated_at"`
}

func connectorView(r *connectorRow) integrationConnectorView {
	config := map[string]any{}
	if len(r.ConfigRaw) > 0 {
		_ = json.Unmarshal(r.ConfigRaw, &config)
	}
	if config == nil {
		config = map[string]any{}
	}
	v := integrationConnectorView{
		ID:              r.ID,
		Provider:        r.Provider,
		Name:            r.Name,
		Environment:     r.Environment,
		BaseURL:         r.BaseURL,
		Config:          config,
		Status:          r.Status,
		CredentialSet:   r.Ciphertext != "",
		CredentialHint:  r.Hint,
		OAuthAuthorized: r.OAuthAuthorized,
		LastTestAt:      r.LastTestAt,
		LastTestStatus:  r.LastTestStatus,
		LastTestMessage: r.LastTestMessage,
		LastSyncAt:      r.LastSyncAt,
		LastSyncStatus:  r.LastSyncStatus,
		LastSyncError:   r.LastSyncError,
		TokenExpiresAt:  r.TokenExpiresAt,
		CreatedBy:       r.CreatedBy,
		CreatedAt:       r.CreatedAt,
		UpdatedAt:       r.UpdatedAt,
	}
	if p, ok := connectors.ProviderByID(r.Provider); ok {
		v.ProviderName = p.Name
	}
	return v
}

type integrationRunView struct {
	ID            string     `json:"id"`
	ConnectorID   string     `json:"connector_id"`
	ResourceType  string     `json:"resource_type"`
	Status        string     `json:"status"`
	PayloadHash   string     `json:"payload_hash,omitempty"`
	ResourceCount int        `json:"resource_count"`
	Attempts      int        `json:"attempts"`
	HTTPStatus    int        `json:"http_status,omitempty"`
	Error         string     `json:"error,omitempty"`
	StartedAt     time.Time  `json:"started_at"`
	CompletedAt   *time.Time `json:"completed_at,omitempty"`
}

type integrationSettings struct {
	Scopes          []string          `json:"scopes,omitempty"`
	ResourceIDs     map[string]string `json:"resource_ids,omitempty"`
	ExternalURLBase string            `json:"external_url_base,omitempty"`
	Owner           string            `json:"owner,omitempty"`
	Assignees       []string          `json:"assignees,omitempty"`
	SourceID        string            `json:"source_id,omitempty"`
	RedirectURI     string            `json:"redirect_uri,omitempty"`
	Region          string            `json:"region,omitempty"`
	InstanceID      string            `json:"instance_id,omitempty"`
	IAMURL          string            `json:"iam_url,omitempty"`
	APIVersion      string            `json:"api_version,omitempty"`
	RoleARN         string            `json:"role_arn,omitempty"`
	Regions         []string          `json:"regions,omitempty"`
}

type vantaCredentials struct {
	ClientID             string     `json:"client_id"`
	ClientSecret         string     `json:"client_secret"`
	RefreshToken         string     `json:"refresh_token,omitempty"`
	AccessToken          string     `json:"access_token,omitempty"`
	AccessTokenExpiresAt *time.Time `json:"access_token_expires_at,omitempty"`
}

type keyProtectCredentials struct {
	APIKey string `json:"api_key"`
}

type qradarCredentials struct {
	APIToken string `json:"sec_token"`
}

// connectorFields is the merged, provider-agnostic input used by both create
// and update so validation lives in exactly one place.
type connectorFields struct {
	Name            string
	Environment     string
	BaseURL         string
	ClientID        string
	ClientSecret    string
	RefreshToken    string
	APIKey          string
	InstanceID      string
	Region          string
	IAMURL          string
	Host            string
	APIToken        string
	APIVersion      string
	Scopes          []string
	ResourceIDs     map[string]string
	ExternalURLBase string
	Owner           string
	Assignees       []string
	SourceID        string
	RedirectURI     string
	AccessKeyID     string
	SecretAccessKey string
	RoleARN         string
	Regions         []string
	Status          string
}

type normalizedConnector struct {
	Provider    string
	Name        string
	Environment string
	BaseURL     string
	Config      integrationSettings
	Credentials any
	Hint        string
	Status      string
}

func (n *normalizedConnector) configJSON() ([]byte, error) {
	return json.Marshal(n.Config)
}

func prepareConnector(provider string, f connectorFields) (*normalizedConnector, error) {
	name := strings.TrimSpace(f.Name)
	if name == "" {
		return nil, errors.New("name is required")
	}
	if len(name) > 255 {
		return nil, errors.New("name must be 255 characters or fewer")
	}
	switch provider {
	case "vanta":
		return prepareVanta(f, name)
	case "ibm_key_protect":
		return prepareKeyProtect(f, name)
	case "ibm_qradar":
		return prepareQRadar(f, name)
	case providerAWS:
		return prepareAWS(f, name)
	default:
		p, ok := connectors.ProviderByID(provider)
		if !ok {
			return nil, fmt.Errorf("unknown provider %q", provider)
		}
		if p.Status != connectors.StatusImplemented {
			return nil, fmt.Errorf("provider %q is %s in this build and cannot be configured yet", provider, p.Status)
		}
		return nil, fmt.Errorf("provider %q has no configuration handler", provider)
	}
}

func prepareVanta(f connectorFields, name string) (*normalizedConnector, error) {
	env, err := vanta.NormalizeEnvironment(f.Environment)
	if err != nil {
		return nil, err
	}
	clientID := strings.TrimSpace(f.ClientID)
	clientSecret := strings.TrimSpace(f.ClientSecret)
	if clientID == "" {
		return nil, errors.New("client_id is required")
	}
	if clientSecret == "" {
		return nil, errors.New("client_secret is required")
	}

	base := strings.TrimRight(strings.TrimSpace(f.BaseURL), "/")
	if base == "" {
		base = vanta.DefaultBaseURL
	}

	s := integrationSettings{
		ExternalURLBase: strings.TrimRight(strings.TrimSpace(f.ExternalURLBase), "/"),
		Owner:           strings.TrimSpace(f.Owner),
		SourceID:        strings.TrimSpace(f.SourceID),
		RedirectURI:     strings.TrimSpace(f.RedirectURI),
		Region:          strings.ToLower(strings.TrimSpace(f.Region)),
	}
	if s.ExternalURLBase == "" {
		s.ExternalURLBase = vanta.DefaultExternalURLBase
	}
	if !strings.HasPrefix(s.ExternalURLBase, "https://") {
		return nil, errors.New("external_url_base must be an https URL")
	}
	if len(s.ExternalURLBase) > 200 {
		return nil, errors.New("external_url_base is too long")
	}
	for _, a := range f.Assignees {
		a = strings.TrimSpace(a)
		if a != "" {
			s.Assignees = append(s.Assignees, a)
		}
	}

	allowed := map[string]bool{
		vanta.ScopeWriteResource: true,
		vanta.ScopeReadResource:  true,
		vanta.ScopeWriteDocument: true,
		vanta.ScopeReadDocument:  true,
	}
	scopes := f.Scopes
	if len(scopes) == 0 {
		scopes = vanta.DefaultScopes()
	}
	seen := map[string]bool{}
	for _, sc := range scopes {
		sc = strings.TrimSpace(sc)
		if sc == "" {
			continue
		}
		if !allowed[sc] {
			return nil, fmt.Errorf("unsupported vanta scope %q", sc)
		}
		if !seen[sc] {
			seen[sc] = true
			s.Scopes = append(s.Scopes, sc)
		}
	}
	if !seen[vanta.ScopeWriteResource] {
		return nil, fmt.Errorf("scopes must include %s to synchronize resources", vanta.ScopeWriteResource)
	}

	supported := map[string]bool{}
	for _, t := range vanta.SupportedResourceTypes() {
		supported[t] = true
	}
	if len(f.ResourceIDs) > 0 {
		s.ResourceIDs = map[string]string{}
		for t, id := range f.ResourceIDs {
			t = strings.TrimSpace(t)
			id = strings.TrimSpace(id)
			if !supported[t] {
				return nil, fmt.Errorf("unsupported vanta resource type %q in resource_ids", t)
			}
			if env == vanta.EnvironmentPublic && t == vanta.ResourceCustomResource {
				return nil, errors.New("custom_resource is only available for private Vanta integrations")
			}
			if id == "" || len(id) > 255 {
				return nil, fmt.Errorf("resource_ids.%s must be a non-empty resource id (max 255 chars)", t)
			}
			s.ResourceIDs[t] = id
		}
	}

	creds := &vantaCredentials{
		ClientID:     clientID,
		ClientSecret: clientSecret,
		RefreshToken: strings.TrimSpace(f.RefreshToken),
	}

	// Validate base URL and credential shape using the real client constructor.
	if _, err := vanta.NewClient(vanta.Config{
		BaseURL:      base,
		ClientID:     clientID,
		ClientSecret: clientSecret,
		Scopes:       s.Scopes,
	}); err != nil {
		return nil, err
	}

	return &normalizedConnector{
		Provider:    "vanta",
		Name:        name,
		Environment: env,
		BaseURL:     base,
		Config:      s,
		Credentials: creds,
		Hint:        maskHint(clientID),
		Status:      normalizeConnectorStatus(f.Status),
	}, nil
}

func prepareKeyProtect(f connectorFields, name string) (*normalizedConnector, error) {
	apiKey := strings.TrimSpace(f.APIKey)
	instanceID := strings.TrimSpace(f.InstanceID)
	if apiKey == "" {
		return nil, errors.New("api_key is required")
	}
	if instanceID == "" {
		return nil, errors.New("instance_id is required")
	}
	region := strings.ToLower(strings.TrimSpace(f.Region))
	base := strings.TrimRight(strings.TrimSpace(f.BaseURL), "/")
	iam := strings.TrimRight(strings.TrimSpace(f.IAMURL), "/")
	if base == "" && region == "" {
		return nil, errors.New("region is required when base_url is not set")
	}
	if _, err := ibmconnectors.NewKeyProtectClient(ibmconnectors.KeyProtectConfig{
		APIKey:     apiKey,
		InstanceID: instanceID,
		Region:     region,
		BaseURL:    base,
		IAMURL:     iam,
	}); err != nil {
		return nil, err
	}
	if base == "" {
		base = "https://" + region + ".kms.cloud.ibm.com"
	}
	return &normalizedConnector{
		Provider:    "ibm_key_protect",
		Name:        name,
		Environment: "private",
		BaseURL:     base,
		Config: integrationSettings{
			InstanceID: instanceID,
			Region:     region,
			IAMURL:     iam,
		},
		Credentials: &keyProtectCredentials{APIKey: apiKey},
		Hint:        maskHint(apiKey),
		Status:      normalizeConnectorStatus(f.Status),
	}, nil
}

func prepareQRadar(f connectorFields, name string) (*normalizedConnector, error) {
	host := strings.TrimSpace(f.Host)
	if host == "" {
		host = strings.TrimSpace(f.BaseURL)
	}
	token := strings.TrimSpace(f.APIToken)
	if host == "" {
		return nil, errors.New("host is required")
	}
	if token == "" {
		return nil, errors.New("sec_token is required")
	}
	version := strings.TrimSpace(f.APIVersion)
	client, err := ibmconnectors.NewQRadarClient(ibmconnectors.QRadarConfig{
		Host:       host,
		APIToken:   token,
		APIVersion: version,
	})
	if err != nil {
		return nil, err
	}
	if version == "" {
		version = "19.0"
	}
	return &normalizedConnector{
		Provider:    "ibm_qradar",
		Name:        name,
		Environment: "private",
		BaseURL:     client.BaseURL(),
		Config: integrationSettings{
			APIVersion: version,
		},
		Credentials: &qradarCredentials{APIToken: token},
		Hint:        maskHint(token),
		Status:      normalizeConnectorStatus(f.Status),
	}, nil
}

func normalizeConnectorStatus(s string) string {
	switch strings.ToLower(strings.TrimSpace(s)) {
	case "disabled":
		return "disabled"
	default:
		return "active"
	}
}

// maskHint returns a short non-reversible prefix suitable for display. It never
// reveals enough of a secret to be useful.
func maskHint(secret string) string {
	secret = strings.TrimSpace(secret)
	if len(secret) <= 8 {
		return "••••"
	}
	return secret[:3] + "…" + secret[len(secret)-2:]
}

func (h *IntegrationHandler) encryptCredentials(tenantID, connectorID string, creds any) (string, error) {
	key, err := h.keyLoader()
	if err != nil {
		return "", err
	}
	raw, err := json.Marshal(creds)
	if err != nil {
		return "", err
	}
	return connectors.EncryptSecret(raw, key, connectors.CredentialAAD(tenantID, connectorID))
}

func (h *IntegrationHandler) decryptCredentials(row *connectorRow, out any) error {
	if row.Ciphertext == "" {
		return errors.New("connector has no stored credentials")
	}
	key, err := h.keyLoader()
	if err != nil {
		return err
	}
	raw, err := connectors.DecryptSecret(row.Ciphertext, key, connectors.CredentialAAD(row.TenantID, row.ID))
	if err != nil {
		return err
	}
	return json.Unmarshal(raw, out)
}

func (h *IntegrationHandler) loadConnector(ctx context.Context, tenantID, id string) (*connectorRow, error) {
	if !isUUID(id) {
		return nil, sql.ErrNoRows
	}
	row := h.db.QueryRowContext(ctx,
		`SELECT `+connectorColumns+` FROM integration_connectors WHERE id = $1 AND tenant_id = $2`,
		id, tenantID)
	return scanConnectorRow(row)
}

func isUUID(s string) bool {
	if len(s) != 36 {
		return false
	}
	_, err := uuid.Parse(s)
	return err == nil
}

func integrationFail(c *gin.Context, status int, code, message string) {
	c.JSON(status, gin.H{"error": code, "message": message})
}

func (h *IntegrationHandler) audit(c *gin.Context, tenantID, eventType, resourceType, resourceID, result string, status int) {
	if !enterpriseDBReady(h.db) || tenantID == "" {
		return
	}
	requestID := c.GetString("request_id")
	if requestID == "" {
		requestID = uuid.NewString()
	}
	_, err := h.db.ExecContext(c.Request.Context(), `
		INSERT INTO audit_events (tenant_id, event_type, request_id, method, path, status, ip, user_agent, actor_id, actor_role, resource_type, resource_id, result)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
		tenantID, eventType, requestID, c.Request.Method, c.Request.URL.Path, status,
		c.ClientIP(), c.Request.UserAgent(), c.GetString("user_id"), c.GetString("role"),
		resourceType, resourceID, result,
	)
	if err != nil && h.logger != nil {
		h.logger.WithError(err).Warn("integration audit event write failed")
	}
}

// ListIntegrationCatalog returns the static provider catalog plus how many
// connectors the current tenant has configured per provider.
func (h *IntegrationHandler) ListIntegrationCatalog(c *gin.Context) {
	if !abortIfNoDB(c, h.db) {
		return
	}
	tenantID, ok := jwtTenantOrAbort(c)
	if !ok {
		return
	}
	counts := map[string]int{}
	rows, err := h.db.QueryContext(c.Request.Context(),
		`SELECT provider, COUNT(*) FROM integration_connectors WHERE tenant_id = $1 GROUP BY provider`, tenantID)
	if err == nil {
		defer func() { _ = rows.Close() }()
		for rows.Next() {
			var provider string
			var count int
			if err := rows.Scan(&provider, &count); err == nil {
				counts[provider] = count
			}
		}
	}
	catalog := connectors.Catalog()
	items := make([]gin.H, 0, len(catalog))
	implemented, planned := 0, 0
	for _, p := range catalog {
		if p.Status == connectors.StatusImplemented {
			implemented++
		} else {
			planned++
		}
		items = append(items, gin.H{
			"id":           p.ID,
			"name":         p.Name,
			"vendor":       p.Vendor,
			"category":     p.Category,
			"status":       p.Status,
			"auth":         p.Auth,
			"summary":      p.Summary,
			"docs_url":     p.DocsURL,
			"capabilities": p.Capabilities,
			"data":         p.Data,
			"requires":     p.Requires,
			"notes":        p.Notes,
			"configured":   counts[p.ID],
		})
	}
	c.JSON(http.StatusOK, gin.H{
		"providers":            items,
		"total":                len(items),
		"implemented":          implemented,
		"not_implemented":      planned,
		"tenant_connector_ids": len(counts),
	})
}

// GetIntegrationSummary reports what the tenant has configured and the
// connector framework's capabilities.
func (h *IntegrationHandler) GetIntegrationSummary(c *gin.Context) {
	if !abortIfNoDB(c, h.db) {
		return
	}
	tenantID, ok := jwtTenantOrAbort(c)
	if !ok {
		return
	}
	ctx := c.Request.Context()
	var total, active int
	if err := h.db.QueryRowContext(ctx,
		`SELECT COUNT(*), COUNT(*) FILTER (WHERE status = 'active') FROM integration_connectors WHERE tenant_id = $1`,
		tenantID).Scan(&total, &active); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to summarize integrations"})
		return
	}
	byProvider := map[string]int{}
	rows, err := h.db.QueryContext(ctx,
		`SELECT provider, COUNT(*) FROM integration_connectors WHERE tenant_id = $1 GROUP BY provider`, tenantID)
	if err == nil {
		defer func() { _ = rows.Close() }()
		for rows.Next() {
			var provider string
			var count int
			if err := rows.Scan(&provider, &count); err == nil {
				byProvider[provider] = count
			}
		}
	}
	var runs int
	var lastRun *time.Time
	if err := h.db.QueryRowContext(ctx,
		`SELECT COUNT(*), MAX(completed_at) FROM integration_sync_runs WHERE tenant_id = $1`, tenantID).
		Scan(&runs, &lastRun); err != nil {
		runs = 0
	}
	credentialKeyConfigured := false
	if _, err := h.keyLoader(); err == nil {
		credentialKeyConfigured = true
	}
	catalog := connectors.Catalog()
	implemented := 0
	for _, p := range catalog {
		if p.Status == connectors.StatusImplemented {
			implemented++
		}
	}
	c.JSON(http.StatusOK, gin.H{
		"connectors_total":          total,
		"connectors_active":         active,
		"by_provider":               byProvider,
		"sync_runs_total":           runs,
		"last_sync_completed_at":    lastRun,
		"providers_available":       len(catalog),
		"providers_implemented":     implemented,
		"credential_key_configured": credentialKeyConfigured,
	})
}

func (h *IntegrationHandler) ListIntegrationConnectors(c *gin.Context) {
	if !abortIfNoDB(c, h.db) {
		return
	}
	tenantID, ok := jwtTenantOrAbort(c)
	if !ok {
		return
	}
	rows, err := h.db.QueryContext(c.Request.Context(),
		`SELECT `+connectorColumns+` FROM integration_connectors WHERE tenant_id = $1 ORDER BY created_at DESC`, tenantID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to list integration connectors"})
		return
	}
	defer func() { _ = rows.Close() }()
	out := make([]integrationConnectorView, 0)
	for rows.Next() {
		r, err := scanConnectorRow(rows)
		if err != nil {
			continue
		}
		out = append(out, connectorView(r))
	}
	c.JSON(http.StatusOK, gin.H{"connectors": out, "total": len(out)})
}

type connectorRequest struct {
	Provider        string            `json:"provider"`
	Name            string            `json:"name"`
	Environment     string            `json:"environment"`
	BaseURL         string            `json:"base_url"`
	ClientID        string            `json:"client_id"`
	ClientSecret    string            `json:"client_secret"`
	RefreshToken    string            `json:"refresh_token"`
	APIKey          string            `json:"api_key"`
	InstanceID      string            `json:"instance_id"`
	Region          string            `json:"region"`
	IAMURL          string            `json:"iam_url"`
	Host            string            `json:"host"`
	APIToken        string            `json:"sec_token"`
	APIVersion      string            `json:"api_version"`
	Scopes          []string          `json:"scopes"`
	ResourceIDs     map[string]string `json:"resource_ids"`
	ExternalURLBase string            `json:"external_url_base"`
	Owner           string            `json:"owner"`
	Assignees       []string          `json:"assignees"`
	SourceID        string            `json:"source_id"`
	RedirectURI     string            `json:"redirect_uri"`
	AccessKeyID     string            `json:"access_key_id"`
	SecretAccessKey string            `json:"secret_access_key"`
	RoleARN         string            `json:"role_arn"`
	Regions         []string          `json:"regions"`
	Status          string            `json:"status"`
}

type connectorUpdateRequest struct {
	Name            *string            `json:"name"`
	Environment     *string            `json:"environment"`
	Status          *string            `json:"status"`
	BaseURL         *string            `json:"base_url"`
	ClientID        *string            `json:"client_id"`
	ClientSecret    *string            `json:"client_secret"`
	RefreshToken    *string            `json:"refresh_token"`
	APIKey          *string            `json:"api_key"`
	InstanceID      *string            `json:"instance_id"`
	Region          *string            `json:"region"`
	IAMURL          *string            `json:"iam_url"`
	Host            *string            `json:"host"`
	APIToken        *string            `json:"sec_token"`
	APIVersion      *string            `json:"api_version"`
	Scopes          *[]string          `json:"scopes"`
	ResourceIDs     *map[string]string `json:"resource_ids"`
	ExternalURLBase *string            `json:"external_url_base"`
	Owner           *string            `json:"owner"`
	Assignees       *[]string          `json:"assignees"`
	SourceID        *string            `json:"source_id"`
	RedirectURI     *string            `json:"redirect_uri"`
	AccessKeyID     *string            `json:"access_key_id"`
	SecretAccessKey *string            `json:"secret_access_key"`
	RoleARN         *string            `json:"role_arn"`
	Regions         *[]string          `json:"regions"`
}

func (h *IntegrationHandler) CreateIntegrationConnector(c *gin.Context) {
	if !abortIfNoDB(c, h.db) {
		return
	}
	tenantID, ok := jwtTenantOrAbort(c)
	if !ok {
		return
	}
	var req connectorRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		integrationFail(c, http.StatusBadRequest, "invalid_request", "Request body must be valid JSON.")
		return
	}
	provider := strings.ToLower(strings.TrimSpace(req.Provider))
	if provider == "" {
		integrationFail(c, http.StatusBadRequest, "provider_required", "provider is required.")
		return
	}
	fields := connectorFields{
		Name:            req.Name,
		Environment:     req.Environment,
		BaseURL:         req.BaseURL,
		ClientID:        req.ClientID,
		ClientSecret:    req.ClientSecret,
		RefreshToken:    req.RefreshToken,
		APIKey:          req.APIKey,
		InstanceID:      req.InstanceID,
		Region:          req.Region,
		IAMURL:          req.IAMURL,
		Host:            req.Host,
		APIToken:        req.APIToken,
		APIVersion:      req.APIVersion,
		Scopes:          req.Scopes,
		ResourceIDs:     req.ResourceIDs,
		ExternalURLBase: req.ExternalURLBase,
		Owner:           req.Owner,
		Assignees:       req.Assignees,
		SourceID:        req.SourceID,
		RedirectURI:     req.RedirectURI,
		AccessKeyID:     req.AccessKeyID,
		SecretAccessKey: req.SecretAccessKey,
		RoleARN:         req.RoleARN,
		Regions:         req.Regions,
		Status:          req.Status,
	}
	if provider == "vanta" && strings.TrimSpace(fields.Environment) == "" {
		fields.Environment = vanta.EnvironmentPrivate
	}
	normalized, err := prepareConnector(provider, fields)
	if err != nil {
		integrationFail(c, http.StatusBadRequest, "invalid_connector", err.Error())
		return
	}
	configJSON, err := normalized.configJSON()
	if err != nil {
		integrationFail(c, http.StatusInternalServerError, "config_encode_failed", "Failed to encode connector settings.")
		return
	}
	id := uuid.NewString()
	cipher, err := h.encryptCredentials(tenantID, id, normalized.Credentials)
	if err != nil {
		if errors.Is(err, connectors.ErrEncryptionKeyUnavailable) {
			integrationFail(c, http.StatusServiceUnavailable, "credential_key_unavailable",
				"Credential encryption is not configured on this server. Set RIVICQ_INTEGRATION_ENCRYPTION_KEY to a 32-byte key.")
			return
		}
		integrationFail(c, http.StatusInternalServerError, "credential_encrypt_failed", "Failed to protect connector credentials.")
		return
	}
	now := time.Now().UTC()
	_, err = h.db.ExecContext(c.Request.Context(), `
		INSERT INTO integration_connectors
			(id, tenant_id, provider, name, environment, base_url, config, credential_ciphertext, credential_hint, oauth_authorized, status, created_by, created_at, updated_at)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13)`,
		id, tenantID, normalized.Provider, normalized.Name, normalized.Environment, normalized.BaseURL,
		configJSON, cipher, normalized.Hint, oauthAuthorized(normalized.Provider, normalized.Environment, normalized.Credentials),
		normalized.Status, c.GetString("user_id"), now)
	if err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "duplicate key") {
			integrationFail(c, http.StatusConflict, "connector_name_conflict", "A connector with this provider and name already exists.")
			return
		}
		if h.logger != nil {
			h.logger.WithError(err).Error("create integration connector failed")
		}
		integrationFail(c, http.StatusInternalServerError, "create_failed", "Failed to create connector.")
		return
	}
	h.audit(c, tenantID, "integration.connector.created", "integration_connector", id, "success", http.StatusCreated)
	row, err := h.loadConnector(c.Request.Context(), tenantID, id)
	if err != nil {
		c.JSON(http.StatusCreated, gin.H{"id": id, "provider": normalized.Provider, "name": normalized.Name})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"connector": connectorView(row)})
}

func (h *IntegrationHandler) GetIntegrationConnector(c *gin.Context) {
	if !abortIfNoDB(c, h.db) {
		return
	}
	tenantID, ok := jwtTenantOrAbort(c)
	if !ok {
		return
	}
	row, err := h.loadConnector(c.Request.Context(), tenantID, c.Param("id"))
	if err != nil {
		integrationFail(c, http.StatusNotFound, "connector_not_found", "Connector not found.")
		return
	}
	c.JSON(http.StatusOK, gin.H{"connector": connectorView(row)})
}

func (h *IntegrationHandler) UpdateIntegrationConnector(c *gin.Context) {
	if !abortIfNoDB(c, h.db) {
		return
	}
	tenantID, ok := jwtTenantOrAbort(c)
	if !ok {
		return
	}
	row, err := h.loadConnector(c.Request.Context(), tenantID, c.Param("id"))
	if err != nil {
		integrationFail(c, http.StatusNotFound, "connector_not_found", "Connector not found.")
		return
	}
	var patch connectorUpdateRequest
	if err := c.ShouldBindJSON(&patch); err != nil {
		integrationFail(c, http.StatusBadRequest, "invalid_request", "Request body must be valid JSON.")
		return
	}

	var existingConfig integrationSettings
	if len(row.ConfigRaw) > 0 {
		_ = json.Unmarshal(row.ConfigRaw, &existingConfig)
	}
	fields := connectorFields{
		Name:            row.Name,
		Environment:     row.Environment,
		BaseURL:         row.BaseURL,
		Region:          existingConfig.Region,
		InstanceID:      existingConfig.InstanceID,
		IAMURL:          existingConfig.IAMURL,
		APIVersion:      existingConfig.APIVersion,
		Scopes:          existingConfig.Scopes,
		ResourceIDs:     existingConfig.ResourceIDs,
		ExternalURLBase: existingConfig.ExternalURLBase,
		Owner:           existingConfig.Owner,
		Assignees:       existingConfig.Assignees,
		SourceID:        existingConfig.SourceID,
		RedirectURI:     existingConfig.RedirectURI,
		RoleARN:         existingConfig.RoleARN,
		Regions:         existingConfig.Regions,
		Status:          row.Status,
	}
	switch row.Provider {
	case "vanta":
		var creds vantaCredentials
		if err := h.decryptCredentials(row, &creds); err != nil {
			integrationFail(c, http.StatusServiceUnavailable, "credential_decrypt_failed", "Stored credentials cannot be decrypted with the configured key.")
			return
		}
		fields.ClientID = creds.ClientID
		fields.ClientSecret = creds.ClientSecret
		fields.RefreshToken = creds.RefreshToken
	case "ibm_key_protect":
		var creds keyProtectCredentials
		if err := h.decryptCredentials(row, &creds); err != nil {
			integrationFail(c, http.StatusServiceUnavailable, "credential_decrypt_failed", "Stored credentials cannot be decrypted with the configured key.")
			return
		}
		fields.APIKey = creds.APIKey
	case "ibm_qradar":
		var creds qradarCredentials
		if err := h.decryptCredentials(row, &creds); err != nil {
			integrationFail(c, http.StatusServiceUnavailable, "credential_decrypt_failed", "Stored credentials cannot be decrypted with the configured key.")
			return
		}
		fields.APIToken = creds.APIToken
		// Host is persisted as the normalized base_url.
		fields.Host = row.BaseURL
		if v := patch.Host; v != nil {
			fields.Host = *v
		}
	case providerAWS:
		var creds awsCredentials
		if err := h.decryptCredentials(row, &creds); err != nil {
			integrationFail(c, http.StatusServiceUnavailable, "credential_decrypt_failed", "Stored credentials cannot be decrypted with the configured key.")
			return
		}
		patchAWS(&fields, creds, patch)
	}

	if v := patch.Name; v != nil {
		fields.Name = *v
	}
	if v := patch.Environment; v != nil {
		fields.Environment = *v
	}
	if v := patch.Status; v != nil {
		fields.Status = *v
	}
	if v := patch.BaseURL; v != nil {
		fields.BaseURL = *v
	}
	if v := patch.ClientID; v != nil {
		fields.ClientID = *v
	}
	if v := patch.ClientSecret; v != nil {
		fields.ClientSecret = *v
	}
	if v := patch.RefreshToken; v != nil {
		fields.RefreshToken = *v
	}
	if v := patch.APIKey; v != nil {
		fields.APIKey = *v
	}
	if v := patch.InstanceID; v != nil {
		fields.InstanceID = *v
	}
	if v := patch.Region; v != nil {
		fields.Region = *v
	}
	if v := patch.IAMURL; v != nil {
		fields.IAMURL = *v
	}
	if v := patch.APIToken; v != nil {
		fields.APIToken = *v
	}
	if v := patch.APIVersion; v != nil {
		fields.APIVersion = *v
	}
	if v := patch.Scopes; v != nil {
		fields.Scopes = *v
	}
	if v := patch.ResourceIDs; v != nil {
		fields.ResourceIDs = *v
	}
	if v := patch.ExternalURLBase; v != nil {
		fields.ExternalURLBase = *v
	}
	if v := patch.Owner; v != nil {
		fields.Owner = *v
	}
	if v := patch.Assignees; v != nil {
		fields.Assignees = *v
	}
	if v := patch.SourceID; v != nil {
		fields.SourceID = *v
	}
	if v := patch.RedirectURI; v != nil {
		fields.RedirectURI = *v
	}

	normalized, err := prepareConnector(row.Provider, fields)
	if err != nil {
		integrationFail(c, http.StatusBadRequest, "invalid_connector", err.Error())
		return
	}
	configJSON, err := normalized.configJSON()
	if err != nil {
		integrationFail(c, http.StatusInternalServerError, "config_encode_failed", "Failed to encode connector settings.")
		return
	}
	cipher, err := h.encryptCredentials(tenantID, row.ID, normalized.Credentials)
	if err != nil {
		integrationFail(c, http.StatusServiceUnavailable, "credential_encrypt_failed", "Credential encryption is not configured on this server.")
		return
	}
	_, err = h.db.ExecContext(c.Request.Context(), `
		UPDATE integration_connectors
		SET name = $1, environment = $2, base_url = $3, config = $4,
		    credential_ciphertext = $5, credential_hint = $6, oauth_authorized = $7, status = $8, updated_at = NOW()
		WHERE id = $9 AND tenant_id = $10`,
		normalized.Name, normalized.Environment, normalized.BaseURL, configJSON,
		cipher, normalized.Hint, oauthAuthorized(normalized.Provider, normalized.Environment, normalized.Credentials),
		normalized.Status, row.ID, tenantID)
	if err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "duplicate key") {
			integrationFail(c, http.StatusConflict, "connector_name_conflict", "A connector with this provider and name already exists.")
			return
		}
		integrationFail(c, http.StatusInternalServerError, "update_failed", "Failed to update connector.")
		return
	}
	h.audit(c, tenantID, "integration.connector.updated", "integration_connector", row.ID, "success", http.StatusOK)
	updated, err := h.loadConnector(c.Request.Context(), tenantID, row.ID)
	if err != nil {
		integrationFail(c, http.StatusInternalServerError, "reload_failed", "Connector updated but could not be reloaded.")
		return
	}
	c.JSON(http.StatusOK, gin.H{"connector": connectorView(updated)})
}

func (h *IntegrationHandler) DeleteIntegrationConnector(c *gin.Context) {
	if !abortIfNoDB(c, h.db) {
		return
	}
	tenantID, ok := jwtTenantOrAbort(c)
	if !ok {
		return
	}
	row, err := h.loadConnector(c.Request.Context(), tenantID, c.Param("id"))
	if err != nil {
		integrationFail(c, http.StatusNotFound, "connector_not_found", "Connector not found.")
		return
	}
	// Best-effort token revocation before deleting a Vanta connector so a
	// removed connector no longer holds a live grant.
	if row.Provider == "vanta" {
		var creds vantaCredentials
		if err := h.decryptCredentials(row, &creds); err == nil {
			var settings integrationSettings
			_ = json.Unmarshal(row.ConfigRaw, &settings)
			if client, err := h.buildVantaClient(row, settings, &creds); err == nil {
				client.SeedTokens(creds.AccessToken, creds.RefreshToken, timeOrZero(creds.AccessTokenExpiresAt))
				token := creds.RefreshToken
				if token == "" {
					token = creds.AccessToken
				}
				if token != "" {
					revokeCtx, cancel := context.WithTimeout(c.Request.Context(), 10*time.Second)
					_ = client.SuspendToken(revokeCtx, token)
					cancel()
				}
			}
		}
	}
	if _, err := h.db.ExecContext(c.Request.Context(),
		`DELETE FROM integration_connectors WHERE id = $1 AND tenant_id = $2`, row.ID, tenantID); err != nil {
		integrationFail(c, http.StatusInternalServerError, "delete_failed", "Failed to delete connector.")
		return
	}
	h.audit(c, tenantID, "integration.connector.deleted", "integration_connector", row.ID, "success", http.StatusOK)
	c.JSON(http.StatusOK, gin.H{"deleted": true, "id": row.ID})
}

// oauthAuthorized reports whether a public Vanta connector has completed the
// authorization-code exchange (a refresh token is stored).
func oauthAuthorized(provider, environment string, creds any) bool {
	if provider != "vanta" || environment != vanta.EnvironmentPublic {
		return false
	}
	vc, ok := creds.(*vantaCredentials)
	return ok && strings.TrimSpace(vc.RefreshToken) != ""
}

func timeOrZero(t *time.Time) time.Time {
	if t == nil {
		return time.Time{}
	}
	return *t
}

func (h *IntegrationHandler) buildVantaClient(row *connectorRow, settings integrationSettings, creds *vantaCredentials) (*vanta.Client, error) {
	scopes := settings.Scopes
	if len(scopes) == 0 {
		scopes = vanta.DefaultScopes()
	}
	client, err := vanta.NewClient(vanta.Config{
		BaseURL:      row.BaseURL,
		ClientID:     creds.ClientID,
		ClientSecret: creds.ClientSecret,
		Scopes:       scopes,
	})
	if err != nil {
		return nil, err
	}
	if creds.AccessToken != "" || creds.RefreshToken != "" {
		client.SeedTokens(creds.AccessToken, creds.RefreshToken, timeOrZero(creds.AccessTokenExpiresAt))
	}
	return client, nil
}

func (h *IntegrationHandler) buildKeyProtectClient(row *connectorRow, settings integrationSettings, creds *keyProtectCredentials) (*ibmconnectors.KeyProtectClient, error) {
	return ibmconnectors.NewKeyProtectClient(ibmconnectors.KeyProtectConfig{
		APIKey:     creds.APIKey,
		InstanceID: settings.InstanceID,
		Region:     settings.Region,
		BaseURL:    row.BaseURL,
		IAMURL:     settings.IAMURL,
	})
}

func (h *IntegrationHandler) buildQRadarClient(row *connectorRow, settings integrationSettings, creds *qradarCredentials) (*ibmconnectors.QRadarClient, error) {
	return ibmconnectors.NewQRadarClient(ibmconnectors.QRadarConfig{
		Host:       row.BaseURL,
		APIToken:   creds.APIToken,
		APIVersion: settings.APIVersion,
	})
}

// persistVantaTokens stores rotated tokens for public integrations. For
// private integrations the client secret re-mints tokens, so only the expiry
// hint is recorded.
func (h *IntegrationHandler) persistVantaTokens(c *gin.Context, row *connectorRow, settings integrationSettings, creds *vantaCredentials, client *vanta.Client) {
	access, expiry := client.AccessToken()
	refresh := client.RefreshToken()
	now := time.Now().UTC()
	if row.Environment == vanta.EnvironmentPublic {
		changed := refresh != creds.RefreshToken || access != creds.AccessToken
		if !changed {
			return
		}
		updated := *creds
		updated.RefreshToken = refresh
		updated.AccessToken = access
		if !expiry.IsZero() {
			exp := expiry
			updated.AccessTokenExpiresAt = &exp
		}
		cipher, err := h.encryptCredentials(row.TenantID, row.ID, &updated)
		if err != nil {
			return
		}
		var expArg any
		if !expiry.IsZero() {
			expArg = expiry
		}
		_, _ = h.db.ExecContext(c.Request.Context(), `
			UPDATE integration_connectors
			SET credential_ciphertext = $1, token_expires_at = $2, oauth_authorized = TRUE, updated_at = $3
			WHERE id = $4 AND tenant_id = $5`,
			cipher, expArg, now, row.ID, row.TenantID)
		*creds = updated
		return
	}
	if !expiry.IsZero() {
		_, _ = h.db.ExecContext(c.Request.Context(), `
			UPDATE integration_connectors SET token_expires_at = $1, updated_at = $2 WHERE id = $3 AND tenant_id = $4`,
			expiry, now, row.ID, row.TenantID)
	}
}

func (h *IntegrationHandler) recordTestResult(c *gin.Context, row *connectorRow, status, message string) {
	message = truncateMessage(message, 500)
	_, _ = h.db.ExecContext(c.Request.Context(), `
		UPDATE integration_connectors
		SET last_test_at = NOW(), last_test_status = $1, last_test_message = $2, updated_at = NOW()
		WHERE id = $3 AND tenant_id = $4`,
		status, message, row.ID, row.TenantID)
}

func truncateMessage(s string, max int) string {
	s = strings.TrimSpace(s)
	if len(s) <= max {
		return s
	}
	return s[:max] + "…"
}

// TestIntegrationConnector verifies stored credentials against the upstream
// API without changing any upstream state.
func (h *IntegrationHandler) TestIntegrationConnector(c *gin.Context) {
	if !abortIfNoDB(c, h.db) {
		return
	}
	tenantID, ok := jwtTenantOrAbort(c)
	if !ok {
		return
	}
	row, err := h.loadConnector(c.Request.Context(), tenantID, c.Param("id"))
	if err != nil {
		integrationFail(c, http.StatusNotFound, "connector_not_found", "Connector not found.")
		return
	}
	if row.Status == "disabled" {
		integrationFail(c, http.StatusConflict, "connector_disabled", "Enable the connector before testing it.")
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 45*time.Second)
	defer cancel()

	var settings integrationSettings
	_ = json.Unmarshal(row.ConfigRaw, &settings)

	verified := "Credentials verified against the provider API."
	var tokenExpires *time.Time
	switch row.Provider {
	case "vanta":
		var creds vantaCredentials
		if err := h.decryptCredentials(row, &creds); err != nil {
			integrationFail(c, http.StatusServiceUnavailable, "credential_decrypt_failed", "Stored credentials cannot be decrypted with the configured key.")
			return
		}
		if row.Environment == vanta.EnvironmentPublic && creds.RefreshToken == "" {
			h.recordTestResult(c, row, "failed", "public integration has not completed OAuth authorization code exchange")
			integrationFail(c, http.StatusConflict, "vanta_authorization_required",
				"Complete the Vanta OAuth authorization code exchange before testing this public integration.")
			return
		}
		client, err := h.buildVantaClient(row, settings, &creds)
		if err != nil {
			h.recordTestResult(c, row, "failed", err.Error())
			integrationFail(c, http.StatusBadRequest, "vanta_client_error", err.Error())
			return
		}
		if _, err := client.EnsureToken(ctx); err != nil {
			h.recordTestResult(c, row, "failed", err.Error())
			integrationFail(c, http.StatusBadGateway, "vanta_auth_failed", truncateMessage(err.Error(), 300))
			return
		}
		h.persistVantaTokens(c, row, settings, &creds, client)
		if _, exp := client.AccessToken(); !exp.IsZero() {
			e := exp
			tokenExpires = &e
		}
	case "ibm_key_protect":
		var creds keyProtectCredentials
		if err := h.decryptCredentials(row, &creds); err != nil {
			integrationFail(c, http.StatusServiceUnavailable, "credential_decrypt_failed", "Stored credentials cannot be decrypted with the configured key.")
			return
		}
		client, err := h.buildKeyProtectClient(row, settings, &creds)
		if err != nil {
			h.recordTestResult(c, row, "failed", err.Error())
			integrationFail(c, http.StatusBadRequest, "ibm_client_error", err.Error())
			return
		}
		if err := client.Health(ctx); err != nil {
			h.recordTestResult(c, row, "failed", err.Error())
			integrationFail(c, http.StatusBadGateway, "ibm_key_protect_failed", truncateMessage(err.Error(), 300))
			return
		}
	case "ibm_qradar":
		var creds qradarCredentials
		if err := h.decryptCredentials(row, &creds); err != nil {
			integrationFail(c, http.StatusServiceUnavailable, "credential_decrypt_failed", "Stored credentials cannot be decrypted with the configured key.")
			return
		}
		client, err := h.buildQRadarClient(row, settings, &creds)
		if err != nil {
			h.recordTestResult(c, row, "failed", err.Error())
			integrationFail(c, http.StatusBadRequest, "ibm_client_error", err.Error())
			return
		}
		if err := client.Health(ctx); err != nil {
			h.recordTestResult(c, row, "failed", err.Error())
			integrationFail(c, http.StatusBadGateway, "ibm_qradar_failed", truncateMessage(err.Error(), 300))
			return
		}
	case providerAWS:
		account, err := h.verifyAWS(ctx, row, settings)
		if err != nil {
			h.recordTestResult(c, row, "failed", err.Error())
			integrationFail(c, http.StatusBadGateway, "aws_failed", truncateMessage(err.Error(), 300))
			return
		}
		verified = "Connected to AWS account " + account + ". Run a scan to check it."
	default:
		integrationFail(c, http.StatusUnprocessableEntity, "provider_not_supported", "This provider has no adapter in this build.")
		return
	}

	message := verified
	if tokenExpires != nil {
		message = fmt.Sprintf("Credentials verified; access token valid until %s.", tokenExpires.UTC().Format(time.RFC3339))
	}
	h.recordTestResult(c, row, "success", message)
	h.audit(c, tenantID, "integration.connector.tested", "integration_connector", row.ID, "success", http.StatusOK)
	c.JSON(http.StatusOK, gin.H{
		"status":           "ok",
		"message":          message,
		"tested_at":        time.Now().UTC(),
		"token_expires_at": tokenExpires,
	})
}

func hashJSON(v any) (string, error) {
	raw, err := json.Marshal(v)
	if err != nil {
		return "", err
	}
	sum := sha256.Sum256(raw)
	return hex.EncodeToString(sum[:]), nil
}

func (h *IntegrationHandler) hasSuccessfulRunWithHash(ctx context.Context, connectorID, resourceType, hash string) bool {
	var exists bool
	err := h.db.QueryRowContext(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM integration_sync_runs
			WHERE connector_id = $1 AND resource_type = $2 AND status = 'success' AND payload_hash = $3
		)`, connectorID, resourceType, hash).Scan(&exists)
	return err == nil && exists
}

func (h *IntegrationHandler) insertRun(ctx context.Context, connectorID, tenantID, resourceType, status, hash string, count, attempts, httpStatus int, errMsg string, startedAt time.Time) *integrationRunView {
	run := &integrationRunView{
		ID:            uuid.NewString(),
		ConnectorID:   connectorID,
		ResourceType:  resourceType,
		Status:        status,
		PayloadHash:   hash,
		ResourceCount: count,
		Attempts:      attempts,
		HTTPStatus:    httpStatus,
		Error:         truncateMessage(errMsg, 1000),
		StartedAt:     startedAt,
	}
	completed := time.Now().UTC()
	_, err := h.db.ExecContext(ctx, `
		INSERT INTO integration_sync_runs
			(id, connector_id, tenant_id, resource_type, status, payload_hash, resource_count, attempts, http_status, error, started_at, completed_at)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
		run.ID, connectorID, tenantID, resourceType, status, hash, count, attempts, httpStatus, run.Error, startedAt, completed)
	if err != nil && h.logger != nil {
		h.logger.WithError(err).Warn("integration sync run insert failed")
	}
	run.CompletedAt = &completed
	return run
}

func (h *IntegrationHandler) updateSyncStatus(ctx context.Context, connectorID, tenantID, status, errMsg string) {
	errMsg = truncateMessage(errMsg, 1000)
	_, _ = h.db.ExecContext(ctx, `
		UPDATE integration_connectors
		SET last_sync_at = NOW(), last_sync_status = $1, last_sync_error = $2, updated_at = NOW()
		WHERE id = $3 AND tenant_id = $4`,
		status, errMsg, connectorID, tenantID)
}

type syncRequest struct {
	Force bool `json:"force"`
}

// SyncIntegrationConnector pushes findings to Vanta or collects metadata from
// IBM Key Protect / QRadar, or scans an AWS account. Vanta syncs are state-of-world per resource type:
// an empty finding set is refused rather than sending an empty payload.
func (h *IntegrationHandler) SyncIntegrationConnector(c *gin.Context) {
	if !abortIfNoDB(c, h.db) {
		return
	}
	tenantID, ok := jwtTenantOrAbort(c)
	if !ok {
		return
	}
	row, err := h.loadConnector(c.Request.Context(), tenantID, c.Param("id"))
	if err != nil {
		integrationFail(c, http.StatusNotFound, "connector_not_found", "Connector not found.")
		return
	}
	if row.Status == "disabled" {
		integrationFail(c, http.StatusConflict, "connector_disabled", "Enable the connector before synchronizing.")
		return
	}
	var req syncRequest
	_ = c.ShouldBindJSON(&req)

	var settings integrationSettings
	_ = json.Unmarshal(row.ConfigRaw, &settings)

	ctx, cancel := context.WithTimeout(c.Request.Context(), 120*time.Second)
	defer cancel()

	var (
		runs        []*integrationRunView
		skipped     []gin.H
		notes       []string
		totalItems  int
		overallErr  string
		responseKey string
		items       any
	)

	switch row.Provider {
	case "vanta":
		var creds vantaCredentials
		if err := h.decryptCredentials(row, &creds); err != nil {
			integrationFail(c, http.StatusServiceUnavailable, "credential_decrypt_failed", "Stored credentials cannot be decrypted with the configured key.")
			return
		}
		if row.Environment == vanta.EnvironmentPublic && creds.RefreshToken == "" {
			integrationFail(c, http.StatusConflict, "vanta_authorization_required",
				"Complete the Vanta OAuth authorization code exchange before syncing this public integration.")
			return
		}
		client, err := h.buildVantaClient(row, settings, &creds)
		if err != nil {
			integrationFail(c, http.StatusBadRequest, "vanta_client_error", err.Error())
			return
		}
		findings := integrationFindingsSource(c)
		if len(findings) == 0 {
			h.updateSyncStatus(ctx, row.ID, tenantID, "failed", "no findings available to sync")
			integrationFail(c, http.StatusConflict, "no_findings",
				"No completed scan findings are available for this tenant. Run a scan before syncing to Vanta.")
			return
		}
		payload, err := vanta.BuildPayload(toVantaFindings(findings), vanta.BuildOptions{
			Environment:     row.Environment,
			ExternalURLBase: settings.ExternalURLBase,
			Owner:           settings.Owner,
			Assignees:       settings.Assignees,
			GeneratedAt:     time.Now().UTC(),
		})
		if err != nil {
			integrationFail(c, http.StatusBadRequest, "vanta_payload_failed", err.Error())
			return
		}
		notes = payload.Notes
		for kind, n := range payload.Skipped {
			if n > 0 {
				notes = append(notes, fmt.Sprintf("%d %s finding(s) were not mapped", n, kind))
			}
		}
		types, err := vanta.SyncResourceTypes(row.Environment)
		if err != nil {
			integrationFail(c, http.StatusBadRequest, "vanta_environment_invalid", err.Error())
			return
		}
		for _, resourceType := range types {
			resources := payload.Resources[resourceType]
			if len(resources) == 0 {
				skipped = append(skipped, gin.H{"resource_type": resourceType, "reason": "no_resources_built"})
				continue
			}
			resourceID := strings.TrimSpace(settings.ResourceIDs[resourceType])
			if resourceID == "" {
				skipped = append(skipped, gin.H{"resource_type": resourceType, "reason": "resource_id_missing", "count": len(resources)})
				continue
			}
			hash, err := hashJSON(resources)
			if err != nil {
				integrationFail(c, http.StatusInternalServerError, "hash_failed", "Failed to hash sync payload.")
				return
			}
			started := time.Now().UTC()
			if !req.Force && h.hasSuccessfulRunWithHash(ctx, row.ID, resourceType, hash) {
				run := h.insertRun(ctx, row.ID, tenantID, resourceType, "unchanged", hash, len(resources), 0, 0, "", started)
				runs = append(runs, run)
				totalItems += len(resources)
				continue
			}
			result, putErr := client.PutResources(ctx, resourceType, resourceID, resources)
			if putErr != nil {
				attempts, httpStatus := 0, 0
				var httpErr *connectors.HTTPError
				if errors.As(putErr, &httpErr) {
					httpStatus = httpErr.StatusCode
				}
				run := h.insertRun(ctx, row.ID, tenantID, resourceType, "failed", hash, len(resources), attempts, httpStatus, putErr.Error(), started)
				runs = append(runs, run)
				overallErr = fmt.Sprintf("%s: %s", resourceType, truncateMessage(putErr.Error(), 300))
				continue
			}
			run := h.insertRun(ctx, row.ID, tenantID, resourceType, "success", hash, result.ResourceCount, result.Attempts, result.HTTPStatus, "", started)
			runs = append(runs, run)
			totalItems += result.ResourceCount
		}
		h.persistVantaTokens(c, row, settings, &creds, client)
		responseKey = "resources"

	case "ibm_key_protect":
		var creds keyProtectCredentials
		if err := h.decryptCredentials(row, &creds); err != nil {
			integrationFail(c, http.StatusServiceUnavailable, "credential_decrypt_failed", "Stored credentials cannot be decrypted with the configured key.")
			return
		}
		client, err := h.buildKeyProtectClient(row, settings, &creds)
		if err != nil {
			integrationFail(c, http.StatusBadRequest, "ibm_client_error", err.Error())
			return
		}
		started := time.Now().UTC()
		keys, err := client.ListKeys(ctx, 0)
		if err != nil {
			run := h.insertRun(ctx, row.ID, tenantID, "ibm_key_metadata", "failed", "", 0, 0, 0, err.Error(), started)
			runs = append(runs, run)
			overallErr = err.Error()
			break
		}
		normalized := normalizeKeyMetadata(keys)
		hash, _ := hashJSON(normalized)
		run := h.insertRun(ctx, row.ID, tenantID, "ibm_key_metadata", "success", hash, len(normalized), 1, http.StatusOK, "", started)
		runs = append(runs, run)
		totalItems = len(normalized)
		items = normalized
		responseKey = "resources"
		notes = append(notes, "Key metadata only: key material is never requested by this endpoint.")

	case "ibm_qradar":
		var creds qradarCredentials
		if err := h.decryptCredentials(row, &creds); err != nil {
			integrationFail(c, http.StatusServiceUnavailable, "credential_decrypt_failed", "Stored credentials cannot be decrypted with the configured key.")
			return
		}
		client, err := h.buildQRadarClient(row, settings, &creds)
		if err != nil {
			integrationFail(c, http.StatusBadRequest, "ibm_client_error", err.Error())
			return
		}
		started := time.Now().UTC()
		offenses, err := client.ListOffenses(ctx, 100)
		if err != nil {
			run := h.insertRun(ctx, row.ID, tenantID, "ibm_qradar_offenses", "failed", "", 0, 0, 0, err.Error(), started)
			runs = append(runs, run)
			overallErr = err.Error()
			break
		}
		normalized := normalizeOffenses(offenses)
		hash, _ := hashJSON(normalized)
		run := h.insertRun(ctx, row.ID, tenantID, "ibm_qradar_offenses", "success", hash, len(normalized), 1, http.StatusOK, "", started)
		runs = append(runs, run)
		totalItems = len(normalized)
		items = normalized
		responseKey = "offenses"

	case providerAWS:
		started := time.Now().UTC()
		report, err := h.scanAWS(ctx, row, settings)
		if err != nil {
			runs = append(runs, h.insertRun(ctx, row.ID, tenantID, postureRunType, "failed", "", 0, 1, 0, err.Error(), started))
			overallErr = err.Error()
			break
		}
		runStatus := "success"
		if report.Status != cloudposture.StatusComplete {
			runStatus = "partial"
			overallErr = fmt.Sprintf("%d of %d checks could not be read", report.Summary.ChecksFailed, len(report.Checks))
		}
		hash, _ := hashJSON([]any{report.Findings, report.Assets})
		runs = append(runs, h.insertRun(ctx, row.ID, tenantID, postureRunType, runStatus, hash, len(report.Assets), 1, http.StatusOK, overallErr, started))
		totalItems = len(report.Assets)
		items = report
		responseKey = "report"

	default:
		integrationFail(c, http.StatusUnprocessableEntity, "provider_not_supported", "This provider has no sync adapter in this build.")
		return
	}

	failed, partial := 0, 0
	for _, r := range runs {
		switch r.Status {
		case "failed":
			failed++
		case "partial":
			partial++
		}
	}
	status := "success"
	if failed > 0 {
		status = "failed"
	} else if partial > 0 {
		status = "partial"
	} else if len(runs) == 0 && len(skipped) > 0 {
		status = "skipped"
		overallErr = "nothing was synchronized; configure the missing settings listed in skipped"
	} else if len(runs) == 0 && totalItems == 0 {
		status = "skipped"
		overallErr = "no resources were available to synchronize"
	}
	if status == "success" {
		h.updateSyncStatus(ctx, row.ID, tenantID, "success", "")
	} else {
		if overallErr == "" {
			overallErr = "one or more resource types failed to sync"
		}
		h.updateSyncStatus(ctx, row.ID, tenantID, status, overallErr)
	}
	h.audit(c, tenantID, "integration.connector.synced", "integration_connector", row.ID,
		map[bool]string{true: "success", false: "failure"}[status == "success" || status == "partial"],
		map[bool]int{true: http.StatusOK, false: http.StatusBadGateway}[status == "success" || status == "partial"])

	resp := gin.H{
		"connector_id": row.ID,
		"provider":     row.Provider,
		"status":       status,
		"completed_at": time.Now().UTC(),
		"runs":         runs,
		"skipped":      skipped,
		"notes":        notes,
		"count":        totalItems,
	}
	if items != nil && responseKey != "" {
		resp[responseKey] = items
	}
	c.JSON(http.StatusOK, resp)
}

func toVantaFindings(in []shared.ConnectorFinding) []vanta.Finding {
	out := make([]vanta.Finding, 0, len(in))
	for _, f := range in {
		out = append(out, vanta.Finding{
			ID:             f.ID,
			Fingerprint:    f.Fingerprint,
			Title:          f.Title,
			Description:    f.Description,
			Severity:       f.Severity,
			RuleID:         f.RuleID,
			Category:       f.Category,
			CVE:            f.CVE,
			CVSS:           f.CVSS,
			PackageName:    f.PackageName,
			PackageVersion: f.PackageVersion,
			Asset:          f.Asset,
			FilePath:       f.FilePath,
			Remediation:    f.Remediation,
			Status:         f.Status,
			CreatedAt:      f.CreatedAt,
			UpdatedAt:      f.UpdatedAt,
			QuantumSafe:    f.QuantumSafe,
		})
	}
	return out
}

func normalizeKeyMetadata(keys []ibmconnectors.KeyMetadata) []gin.H {
	out := make([]gin.H, 0, len(keys))
	for _, k := range keys {
		out = append(out, gin.H{
			"unique_id":              "ibm-kp:" + k.ID,
			"provider":               "ibm_key_protect",
			"resource_type":          "key_metadata",
			"name":                   k.Name,
			"algorithm":              k.AlgorithmType,
			"key_type":               k.Type,
			"state":                  k.State,
			"key_ring_id":            k.KeyRingID,
			"extractable":            k.Extractable,
			"imported":               k.Imported,
			"rotation_enabled":       k.RotationOn,
			"rotation_interval_days": k.RotationDays,
			"creation_date":          k.CreationDate,
			"last_rotate_date":       k.LastRotateDate,
			"key_version_id":         k.KeyVersionID,
			"crn":                    k.CRN,
		})
	}
	return out
}

func normalizeOffenses(offenses []ibmconnectors.Offense) []gin.H {
	out := make([]gin.H, 0, len(offenses))
	for _, o := range offenses {
		out = append(out, gin.H{
			"unique_id":         fmt.Sprintf("ibm-qradar:%d", o.ID),
			"provider":          "ibm_qradar",
			"resource_type":     "offense",
			"offense_id":        o.ID,
			"description":       o.Description,
			"offense_type":      o.OffenseType,
			"offense_source":    o.OffenseSource,
			"severity":          o.Severity,
			"magnitude":         o.Magnitude,
			"status":            o.Status,
			"categories":        o.Categories,
			"event_count":       o.EventCount,
			"flow_count":        o.FlowCount,
			"start_time":        o.StartTime,
			"last_updated_time": o.LastUpdatedTime,
		})
	}
	return out
}

type oauthExchangeRequest struct {
	Code        string `json:"code"`
	SourceID    string `json:"source_id"`
	RedirectURI string `json:"redirect_uri"`
}

// ExchangeIntegrationOAuthCode completes the Vanta authorization-code flow for
// public integrations. Tokens are sealed and never echoed back.
func (h *IntegrationHandler) ExchangeIntegrationOAuthCode(c *gin.Context) {
	if !abortIfNoDB(c, h.db) {
		return
	}
	tenantID, ok := jwtTenantOrAbort(c)
	if !ok {
		return
	}
	row, err := h.loadConnector(c.Request.Context(), tenantID, c.Param("id"))
	if err != nil {
		integrationFail(c, http.StatusNotFound, "connector_not_found", "Connector not found.")
		return
	}
	if row.Provider != "vanta" {
		integrationFail(c, http.StatusBadRequest, "unsupported_provider", "OAuth code exchange is only available for Vanta connectors.")
		return
	}
	if row.Environment != vanta.EnvironmentPublic {
		integrationFail(c, http.StatusBadRequest, "not_public", "Authorization code exchange applies to public Vanta integrations only.")
		return
	}
	var req oauthExchangeRequest
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Code) == "" {
		integrationFail(c, http.StatusBadRequest, "code_required", "An authorization code is required.")
		return
	}
	var settings integrationSettings
	_ = json.Unmarshal(row.ConfigRaw, &settings)
	var creds vantaCredentials
	if err := h.decryptCredentials(row, &creds); err != nil {
		integrationFail(c, http.StatusServiceUnavailable, "credential_decrypt_failed", "Stored credentials cannot be decrypted with the configured key.")
		return
	}
	sourceID := strings.TrimSpace(req.SourceID)
	if sourceID == "" {
		sourceID = settings.SourceID
	}
	redirectURI := strings.TrimSpace(req.RedirectURI)
	if redirectURI == "" {
		redirectURI = settings.RedirectURI
	}
	if sourceID == "" {
		integrationFail(c, http.StatusBadRequest, "source_id_required", "source_id is required for the Vanta authorization code exchange.")
		return
	}
	client, err := h.buildVantaClient(row, settings, &creds)
	if err != nil {
		integrationFail(c, http.StatusBadRequest, "vanta_client_error", err.Error())
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 45*time.Second)
	defer cancel()
	tok, httpStatus, err := client.ExchangeAuthorizationCode(ctx, strings.TrimSpace(req.Code), sourceID, redirectURI)
	if err != nil {
		h.audit(c, tenantID, "integration.connector.oauth_exchange", "integration_connector", row.ID, "failure", httpStatus)
		integrationFail(c, http.StatusBadGateway, "vanta_oauth_failed", truncateMessage(err.Error(), 300))
		return
	}
	updated := creds
	updated.RefreshToken = tok.RefreshToken
	updated.AccessToken = tok.AccessToken
	if !tok.ExpiresAt.IsZero() {
		exp := tok.ExpiresAt
		updated.AccessTokenExpiresAt = &exp
	}
	cipher, err := h.encryptCredentials(tenantID, row.ID, &updated)
	if err != nil {
		integrationFail(c, http.StatusServiceUnavailable, "credential_encrypt_failed", "Credential encryption is not configured on this server.")
		return
	}
	if sourceID != "" {
		settings.SourceID = sourceID
	}
	if redirectURI != "" {
		settings.RedirectURI = redirectURI
	}
	configJSON, _ := json.Marshal(settings)
	var expArg any
	if !tok.ExpiresAt.IsZero() {
		expArg = tok.ExpiresAt
	}
	if _, err := h.db.ExecContext(ctx, `
		UPDATE integration_connectors
		SET credential_ciphertext = $1, config = $2, token_expires_at = $3, oauth_authorized = TRUE,
		    last_test_status = '', last_test_message = '', updated_at = NOW()
		WHERE id = $4 AND tenant_id = $5`,
		cipher, configJSON, expArg, row.ID, tenantID); err != nil {
		integrationFail(c, http.StatusInternalServerError, "oauth_store_failed", "Failed to store Vanta authorization.")
		return
	}
	h.audit(c, tenantID, "integration.connector.oauth_exchange", "integration_connector", row.ID, "success", http.StatusOK)
	resp := gin.H{
		"status":     "ok",
		"message":    "Vanta authorization completed; tokens are stored encrypted.",
		"expires_at": expArg,
	}
	if tok.Scope != "" {
		resp["scope"] = tok.Scope
	}
	c.JSON(http.StatusOK, resp)
}

func (h *IntegrationHandler) ListIntegrationSyncRuns(c *gin.Context) {
	if !abortIfNoDB(c, h.db) {
		return
	}
	tenantID, ok := jwtTenantOrAbort(c)
	if !ok {
		return
	}
	row, err := h.loadConnector(c.Request.Context(), tenantID, c.Param("id"))
	if err != nil {
		integrationFail(c, http.StatusNotFound, "connector_not_found", "Connector not found.")
		return
	}
	limit := 50
	if raw := c.Query("limit"); raw != "" {
		var n int
		if _, err := fmt.Sscanf(raw, "%d", &n); err == nil && n > 0 && n <= 200 {
			limit = n
		}
	}
	rows, err := h.db.QueryContext(c.Request.Context(), `
		SELECT id, connector_id, resource_type, status, payload_hash, resource_count, attempts, http_status, error, started_at, completed_at
		FROM integration_sync_runs
		WHERE connector_id = $1 AND tenant_id = $2
		ORDER BY started_at DESC
		LIMIT $3`, row.ID, tenantID, limit)
	if err != nil {
		integrationFail(c, http.StatusInternalServerError, "runs_query_failed", "Failed to load sync runs.")
		return
	}
	defer func() { _ = rows.Close() }()
	runs := make([]integrationRunView, 0)
	for rows.Next() {
		var r integrationRunView
		if err := rows.Scan(&r.ID, &r.ConnectorID, &r.ResourceType, &r.Status, &r.PayloadHash,
			&r.ResourceCount, &r.Attempts, &r.HTTPStatus, &r.Error, &r.StartedAt, &r.CompletedAt); err != nil {
			continue
		}
		runs = append(runs, r)
	}
	c.JSON(http.StatusOK, gin.H{"runs": runs, "total": len(runs)})
}
