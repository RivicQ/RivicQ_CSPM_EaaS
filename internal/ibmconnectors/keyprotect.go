package ibmconnectors

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/rivic-q/cryptobom-saas/internal/connectors"
)

const (
	// DefaultIAMURL is IBM Cloud's IAM token endpoint.
	DefaultIAMURL  = "https://iam.cloud.ibm.com"
	keyProtectPath = "/api/v2/keys"
	// keyProtectMaxPages bounds pagination so a misbehaving endpoint cannot
	// keep a sync running forever.
	keyProtectMaxPages = 20
	keyProtectPageSize = 100
)

// KeyProtectConfig configures the IBM Key Protect metadata client.
type KeyProtectConfig struct {
	APIKey     string
	InstanceID string
	Region     string
	// BaseURL overrides https://<region>.kms.cloud.ibm.com (used by tests and
	// private endpoints).
	BaseURL string
	// IAMURL overrides https://iam.cloud.ibm.com (used by tests).
	IAMURL string
	Options
}

// KeyMetadata is the subset of Key Protect key metadata RivicQ keeps. The
// standard key payload is never requested and has no field here.
type KeyMetadata struct {
	ID             string     `json:"id"`
	Name           string     `json:"name"`
	CRN            string     `json:"crn,omitempty"`
	Type           string     `json:"type,omitempty"`
	State          string     `json:"state,omitempty"`
	AlgorithmType  string     `json:"algorithm_type,omitempty"`
	KeyRingID      string     `json:"key_ring_id,omitempty"`
	Description    string     `json:"description,omitempty"`
	Extractable    bool       `json:"extractable"`
	Imported       bool       `json:"imported"`
	CreationDate   *time.Time `json:"creation_date,omitempty"`
	CreatedBy      string     `json:"created_by,omitempty"`
	LastRotateDate *time.Time `json:"last_rotate_date,omitempty"`
	RotationOn     bool       `json:"rotation_enabled"`
	RotationDays   int        `json:"rotation_interval_days,omitempty"`
	KeyVersionID   string     `json:"key_version_id,omitempty"`
}

// KeyProtectClient reads key metadata from IBM Key Protect.
type KeyProtectClient struct {
	apiKey     string
	instanceID string
	baseURL    string
	iamURL     string
	httpClient *http.Client
	limiter    *connectors.RateLimiter
	retry      connectors.RetryPolicy
	now        func() time.Time

	mu         sync.Mutex
	iamToken   string
	iamExpires time.Time
}

// NewKeyProtectClient validates configuration.
func NewKeyProtectClient(cfg KeyProtectConfig) (*KeyProtectClient, error) {
	if strings.TrimSpace(cfg.APIKey) == "" {
		return nil, errors.New("ibm api_key is required")
	}
	if strings.TrimSpace(cfg.InstanceID) == "" {
		return nil, errors.New("ibm key protect instance_id is required")
	}
	base := strings.TrimRight(strings.TrimSpace(cfg.BaseURL), "/")
	if base == "" {
		region := strings.TrimSpace(cfg.Region)
		if region == "" {
			return nil, errors.New("ibm key protect region is required when base_url is not set")
		}
		base = "https://" + region + ".kms.cloud.ibm.com"
	}
	if err := requireHTTPS(base); err != nil {
		return nil, fmt.Errorf("key protect base_url: %w", err)
	}
	iam := strings.TrimRight(strings.TrimSpace(cfg.IAMURL), "/")
	if iam == "" {
		iam = DefaultIAMURL
	}
	if err := requireHTTPS(iam); err != nil {
		return nil, fmt.Errorf("iam_url: %w", err)
	}
	retry, limit := cfg.Options.retryPolicy()
	return &KeyProtectClient{
		apiKey:     cfg.APIKey,
		instanceID: cfg.InstanceID,
		baseURL:    base,
		iamURL:     iam,
		httpClient: cfg.Options.client(),
		limiter:    connectors.NewRateLimiter(limit, 1),
		retry:      retry,
		now:        time.Now,
	}, nil
}

// BaseURL returns the configured Key Protect API base.
func (c *KeyProtectClient) BaseURL() string { return c.baseURL }

// iamAccessToken exchanges the API key for an IAM bearer token, caching it
// until shortly before expiry.
func (c *KeyProtectClient) iamAccessToken(ctx context.Context) (string, error) {
	c.mu.Lock()
	if c.iamToken != "" && c.now().Add(2*time.Minute).Before(c.iamExpires) {
		tok := c.iamToken
		c.mu.Unlock()
		return tok, nil
	}
	c.mu.Unlock()

	form := url.Values{}
	form.Set("grant_type", "urn:ibm:params:oauth:grant-type:apikey")
	form.Set("apikey", c.apiKey)
	body := []byte(form.Encode())

	status, respBody, _, _, err := connectors.DoJSONRequest(ctx, c.httpClient, c.limiter, c.retry, func(ctx context.Context) (*http.Request, error) {
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.iamURL+"/identity/token", strings.NewReader(string(body)))
		if err != nil {
			return nil, err
		}
		req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		req.Header.Set("Accept", "application/json")
		return req, nil
	}, 1<<20)
	if err != nil {
		return "", err
	}
	if status < 200 || status >= 300 {
		return "", fmt.Errorf("ibm iam token endpoint returned HTTP %d", status)
	}
	var tok struct {
		AccessToken string `json:"access_token"`
		ExpiresIn   int    `json:"expires_in"`
		TokenType   string `json:"token_type"`
	}
	if err := json.Unmarshal(respBody, &tok); err != nil || tok.AccessToken == "" {
		return "", errors.New("ibm iam token response missing access_token")
	}
	if tok.ExpiresIn <= 0 {
		tok.ExpiresIn = 3600
	}
	c.mu.Lock()
	c.iamToken = tok.AccessToken
	c.iamExpires = c.now().Add(time.Duration(tok.ExpiresIn) * time.Second)
	c.mu.Unlock()
	return tok.AccessToken, nil
}

// ListKeys returns key metadata from /api/v2/keys only. It never calls the
// per-key endpoint, so standard key material cannot be retrieved.
func (c *KeyProtectClient) ListKeys(ctx context.Context, limit int) ([]KeyMetadata, error) {
	token, err := c.iamAccessToken(ctx)
	if err != nil {
		return nil, err
	}
	pageSize := limit
	if pageSize <= 0 || pageSize > keyProtectPageSize {
		pageSize = keyProtectPageSize
	}
	var out []KeyMetadata
	for page := 0; page < keyProtectMaxPages; page++ {
		if limit > 0 && len(out) >= limit {
			break
		}
		offset := page * pageSize
		endpoint := fmt.Sprintf("%s%s?limit=%d&offset=%d", c.baseURL, keyProtectPath, pageSize, offset)
		status, body, _, _, err := connectors.DoJSONRequest(ctx, c.httpClient, c.limiter, c.retry, func(ctx context.Context) (*http.Request, error) {
			req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
			if err != nil {
				return nil, err
			}
			req.Header.Set("Authorization", "Bearer "+token)
			req.Header.Set("bluemix-instance", c.instanceID)
			req.Header.Set("Accept", "application/json")
			return req, nil
		}, 8<<20)
		if err != nil {
			return nil, err
		}
		if status < 200 || status >= 300 {
			return nil, fmt.Errorf("ibm key protect list keys returned HTTP %d", status)
		}
		var resp struct {
			Metadata struct {
				CollectionTotal int `json:"collectionTotal"`
			} `json:"metadata"`
			Resources []kpKey `json:"resources"`
		}
		if err := json.Unmarshal(body, &resp); err != nil {
			return nil, fmt.Errorf("decode key protect response: %w", err)
		}
		for _, k := range resp.Resources {
			out = append(out, k.toMetadata())
			if limit > 0 && len(out) >= limit {
				break
			}
		}
		if len(resp.Resources) < pageSize {
			break
		}
	}
	return out, nil
}

// Health verifies IAM authentication and key listing with a single page.
func (c *KeyProtectClient) Health(ctx context.Context) error {
	_, err := c.ListKeys(ctx, 1)
	return err
}

// kpKey mirrors the documented Key Protect list response fields we consume.
// There is deliberately no payload field: unknown JSON fields are ignored.
type kpKey struct {
	ID             string     `json:"id"`
	Name           string     `json:"name"`
	CRN            string     `json:"crn"`
	Type           string     `json:"type"`
	State          string     `json:"state"`
	AlgorithmType  string     `json:"algorithmType"`
	KeyRingID      string     `json:"keyRingID"`
	Description    string     `json:"description"`
	Extractable    bool       `json:"extractable"`
	Imported       bool       `json:"imported"`
	CreationDate   *time.Time `json:"creationDate"`
	CreatedBy      string     `json:"createdBy"`
	LastRotateDate *time.Time `json:"lastRotateDate"`
	Rotation       *struct {
		Enabled  bool `json:"enabled"`
		Interval int  `json:"interval"`
	} `json:"rotation"`
	KeyVersion *struct {
		ID string `json:"id"`
	} `json:"keyVersion"`
}

func (k kpKey) toMetadata() KeyMetadata {
	m := KeyMetadata{
		ID:             k.ID,
		Name:           k.Name,
		CRN:            k.CRN,
		Type:           k.Type,
		State:          k.State,
		AlgorithmType:  k.AlgorithmType,
		KeyRingID:      k.KeyRingID,
		Description:    k.Description,
		Extractable:    k.Extractable,
		Imported:       k.Imported,
		CreationDate:   k.CreationDate,
		CreatedBy:      k.CreatedBy,
		LastRotateDate: k.LastRotateDate,
	}
	if k.Rotation != nil {
		m.RotationOn = k.Rotation.Enabled
		m.RotationDays = k.Rotation.Interval
	}
	if k.KeyVersion != nil {
		m.KeyVersionID = k.KeyVersion.ID
	}
	return m
}

func requireHTTPS(raw string) error {
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" {
		return fmt.Errorf("invalid url %q", raw)
	}
	host := strings.ToLower(u.Hostname())
	if u.Scheme == "https" {
		return nil
	}
	if u.Scheme == "http" && (host == "localhost" || host == "127.0.0.1" || host == "::1") {
		return nil
	}
	return errors.New("url must use https")
}
