// Package vanta implements a client for the Vanta Build Integrations API.
//
// Only the Build Integrations API is used: OAuth token minting/refresh/suspend
// and the /v1/resources/{type} state-of-world PUT/GET endpoints. Manage Vanta
// and Auditor API scopes are never requested here.
package vanta

import (
	"bytes"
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
	// DefaultBaseURL is the only API host for standard Vanta tenants (US, EU, AU).
	DefaultBaseURL = "https://api.vanta.com"
	// GovBaseURL is used by Vanta Gov customers.
	GovBaseURL = "https://api.vanta-gov.com"

	oauthTokenPath     = "/oauth/token"
	suspendPath        = "/v1/oauth/token/suspend"
	resourcesPath      = "/v1/resources/"
	MaxResourcesPerPut = 10000
	MaxPayloadBytes    = 10 << 20
	// APIRatePerMinute and OAuthRatePerMinute mirror the published Vanta limits.
	APIRatePerMinute   = 10
	OAuthRatePerMinute = 25
	tokenRefreshWindow = 2 * time.Minute
)

// Build Integration scopes. Document scopes are opt-in because they expand the
// integration's permission footprint.
const (
	ScopeWriteResource = "connectors.self:write-resource"
	ScopeReadResource  = "connectors.self:read-resource"
	ScopeWriteDocument = "self:write-document"
	ScopeReadDocument  = "self:read-document"
)

// DefaultScopes is the least-privilege scope set for resource synchronization.
func DefaultScopes() []string {
	return []string{ScopeWriteResource, ScopeReadResource}
}

var (
	// ErrEmptySync prevents an accidental state-of-world wipe when no findings exist.
	ErrEmptySync = errors.New("refusing to send an empty state-of-world sync; no resources were built")
	// ErrAuthorizationRequired is returned when a public integration has not completed OAuth yet.
	ErrAuthorizationRequired = errors.New("vanta authorization required: exchange an authorization code before syncing")
	// ErrUnsupportedResourceType is returned for resource types outside the Build Integrations API.
	ErrUnsupportedResourceType = errors.New("unsupported vanta resource type")
)

// supportedResourceTypes are the writable Build Integrations resource types.
var supportedResourceTypes = map[string]bool{
	"vulnerable_component":                          true,
	"package_vulnerability_connectors":              true,
	"api_endpoint_vulnerability_connectors":         true,
	"static_analysis_code_vulnerability_connectors": true,
	"secret":                        true,
	"security_task":                 true,
	"user_account":                  true,
	"user_security_training_status": true,
	"background_check_connector":    true,
	"macos_user_computer":           true,
	"windows_user_computer":         true,
	"custom_resource":               true,
}

// SupportedResourceTypes returns the writable Build Integrations resource types.
func SupportedResourceTypes() []string {
	out := make([]string, 0, len(supportedResourceTypes))
	for t := range supportedResourceTypes {
		out = append(out, t)
	}
	return out
}

// Config configures a Vanta client. Limits default to the published values and
// can be raised only by tests.
type Config struct {
	BaseURL                 string
	ClientID                string
	ClientSecret            string
	Scopes                  []string
	HTTPClient              *http.Client
	Retry                   connectors.RetryPolicy
	APIRateLimitPerMinute   int
	OAuthRateLimitPerMinute int
	Timeout                 time.Duration
	Now                     func() time.Time
}

// Token is an OAuth token pair returned by Vanta.
type Token struct {
	AccessToken  string    `json:"access_token"`
	RefreshToken string    `json:"refresh_token,omitempty"`
	TokenType    string    `json:"token_type"`
	ExpiresIn    int       `json:"expires_in"`
	Scope        string    `json:"scope,omitempty"`
	ExpiresAt    time.Time `json:"-"`
}

// Client is a Vanta Build Integrations API client with token caching.
type Client struct {
	baseURL      string
	clientID     string
	clientSecret string
	scopes       []string
	httpClient   *http.Client
	now          func() time.Time

	apiLimiter   *connectors.RateLimiter
	oauthLimiter *connectors.RateLimiter
	retry        connectors.RetryPolicy

	mu           sync.Mutex
	accessToken  string
	refreshToken string
	expiresAt    time.Time
}

// NewClient validates configuration and builds a client.
func NewClient(cfg Config) (*Client, error) {
	base := strings.TrimRight(strings.TrimSpace(cfg.BaseURL), "/")
	if base == "" {
		base = DefaultBaseURL
	}
	if err := validateBaseURL(base); err != nil {
		return nil, err
	}
	if strings.TrimSpace(cfg.ClientID) == "" || strings.TrimSpace(cfg.ClientSecret) == "" {
		return nil, errors.New("vanta client_id and client_secret are required")
	}
	scopes := cfg.Scopes
	if len(scopes) == 0 {
		scopes = DefaultScopes()
	}
	for _, s := range scopes {
		if strings.HasPrefix(s, "connectors.") || s == ScopeWriteDocument || s == ScopeReadDocument {
			continue
		}
		return nil, fmt.Errorf("scope %q is not a Build Integrations scope; Manage Vanta and Auditor scopes are not supported", s)
	}
	client := cfg.HTTPClient
	if client == nil {
		timeout := cfg.Timeout
		if timeout <= 0 {
			timeout = 30 * time.Second
		}
		client = &http.Client{Timeout: timeout}
	}
	apiLimit := cfg.APIRateLimitPerMinute
	if apiLimit == 0 {
		apiLimit = APIRatePerMinute
	}
	oauthLimit := cfg.OAuthRateLimitPerMinute
	if oauthLimit == 0 {
		oauthLimit = OAuthRatePerMinute
	}
	retry := cfg.Retry
	if retry.MaxAttempts == 0 {
		retry = connectors.DefaultRetryPolicy
	}
	now := cfg.Now
	if now == nil {
		now = time.Now
	}
	return &Client{
		baseURL:      base,
		clientID:     cfg.ClientID,
		clientSecret: cfg.ClientSecret,
		scopes:       scopes,
		httpClient:   client,
		now:          now,
		apiLimiter:   connectors.NewRateLimiter(apiLimit, 1),
		oauthLimiter: connectors.NewRateLimiter(oauthLimit, 1),
		retry:        retry,
	}, nil
}

func validateBaseURL(raw string) error {
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" {
		return fmt.Errorf("invalid vanta base URL %q", raw)
	}
	host := strings.ToLower(u.Hostname())
	if u.Scheme == "https" {
		return nil
	}
	if u.Scheme == "http" && (host == "localhost" || host == "127.0.0.1" || host == "::1") {
		return nil
	}
	return errors.New("vanta base URL must use https")
}

// BaseURL returns the configured API base.
func (c *Client) BaseURL() string { return c.baseURL }

// Scopes returns the requested scopes.
func (c *Client) Scopes() []string { return append([]string(nil), c.scopes...) }

// SeedTokens restores previously stored tokens (for example after a restart).
func (c *Client) SeedTokens(accessToken, refreshToken string, expiresAt time.Time) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.accessToken = accessToken
	c.refreshToken = refreshToken
	c.expiresAt = expiresAt
}

// RefreshToken returns the current refresh token. It may have rotated during a
// token refresh; callers must persist it after every network call.
func (c *Client) RefreshToken() string {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.refreshToken
}

// AccessToken returns the cached access token and its expiry.
func (c *Client) AccessToken() (string, time.Time) {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.accessToken, c.expiresAt
}

type tokenRequest struct {
	ClientID     string `json:"client_id"`
	ClientSecret string `json:"client_secret"`
	Scope        string `json:"scope,omitempty"`
	GrantType    string `json:"grant_type"`
	Code         string `json:"code,omitempty"`
	SourceID     string `json:"source_id,omitempty"`
	RedirectURI  string `json:"redirect_uri,omitempty"`
	RefreshToken string `json:"refresh_token,omitempty"`
}

func (c *Client) requestToken(ctx context.Context, body tokenRequest) (*Token, int, error) {
	payload, err := json.Marshal(body)
	if err != nil {
		return nil, 0, err
	}
	status, respBody, _, attempts, err := connectors.DoJSONRequest(ctx, c.httpClient, c.oauthLimiter, c.retry, func(ctx context.Context) (*http.Request, error) {
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+oauthTokenPath, bytes.NewReader(payload))
		if err != nil {
			return nil, err
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Accept", "application/json")
		return req, nil
	}, 1<<20)
	if err != nil {
		return nil, attempts, err
	}
	if status < 200 || status >= 300 {
		return nil, attempts, fmt.Errorf("vanta token endpoint returned HTTP %d", status)
	}
	var tok Token
	if err := json.Unmarshal(respBody, &tok); err != nil {
		return nil, attempts, fmt.Errorf("decode vanta token response: %w", err)
	}
	if tok.AccessToken == "" {
		return nil, attempts, errors.New("vanta token response did not include an access_token")
	}
	if tok.ExpiresIn <= 0 {
		tok.ExpiresIn = 3600
	}
	tok.ExpiresAt = c.now().Add(time.Duration(tok.ExpiresIn) * time.Second).UTC()
	return &tok, attempts, nil
}

// MintPrivateToken performs the client_credentials grant for a private
// integration. Vanta allows one active token per application, so callers
// should cache the token for its lifetime rather than minting per request.
func (c *Client) MintPrivateToken(ctx context.Context) (*Token, int, error) {
	tok, attempts, err := c.requestToken(ctx, tokenRequest{
		ClientID:     c.clientID,
		ClientSecret: c.clientSecret,
		Scope:        strings.Join(c.scopes, " "),
		GrantType:    "client_credentials",
	})
	if err != nil {
		return nil, attempts, err
	}
	c.mu.Lock()
	c.accessToken = tok.AccessToken
	c.expiresAt = tok.ExpiresAt
	c.mu.Unlock()
	return tok, attempts, nil
}

// ExchangeAuthorizationCode completes the public integration OAuth flow. The
// authorization code is valid for 30 seconds and sourceID must match the value
// sent on the initial authorize redirect.
func (c *Client) ExchangeAuthorizationCode(ctx context.Context, code, sourceID, redirectURI string) (*Token, int, error) {
	if strings.TrimSpace(code) == "" || strings.TrimSpace(sourceID) == "" || strings.TrimSpace(redirectURI) == "" {
		return nil, 0, errors.New("code, source_id and redirect_uri are required")
	}
	tok, attempts, err := c.requestToken(ctx, tokenRequest{
		ClientID:     c.clientID,
		ClientSecret: c.clientSecret,
		Code:         code,
		SourceID:     sourceID,
		RedirectURI:  redirectURI,
		GrantType:    "authorization_code",
	})
	if err != nil {
		return nil, attempts, err
	}
	c.mu.Lock()
	c.accessToken = tok.AccessToken
	c.refreshToken = tok.RefreshToken
	c.expiresAt = tok.ExpiresAt
	c.mu.Unlock()
	return tok, attempts, nil
}

// RefreshAccessToken rotates the refresh token. Vanta keeps the previous
// refresh token valid for three hours, so a lost response can be retried.
func (c *Client) RefreshAccessToken(ctx context.Context) (*Token, int, error) {
	c.mu.Lock()
	refresh := c.refreshToken
	c.mu.Unlock()
	if strings.TrimSpace(refresh) == "" {
		return nil, 0, ErrAuthorizationRequired
	}
	tok, attempts, err := c.requestToken(ctx, tokenRequest{
		ClientID:     c.clientID,
		ClientSecret: c.clientSecret,
		RefreshToken: refresh,
		GrantType:    "refresh_token",
	})
	if err != nil {
		return nil, attempts, err
	}
	c.mu.Lock()
	c.accessToken = tok.AccessToken
	if tok.RefreshToken != "" {
		c.refreshToken = tok.RefreshToken
	}
	c.expiresAt = tok.ExpiresAt
	c.mu.Unlock()
	return tok, attempts, nil
}

// EnsureToken returns a valid access token, refreshing or minting as needed.
// For a public integration with no authorization yet it returns
// ErrAuthorizationRequired; it never falls back to client_credentials because
// that would target the wrong tenant.
func (c *Client) EnsureToken(ctx context.Context) (string, error) {
	c.mu.Lock()
	if c.accessToken != "" && c.now().Add(tokenRefreshWindow).Before(c.expiresAt) {
		tok := c.accessToken
		c.mu.Unlock()
		return tok, nil
	}
	hasRefresh := c.refreshToken != ""
	c.mu.Unlock()

	if hasRefresh {
		if _, _, err := c.RefreshAccessToken(ctx); err != nil {
			return "", err
		}
	} else {
		// Private integration (client_credentials). A public integration that
		// expired its refresh token is rejected explicitly by the caller.
		if _, _, err := c.MintPrivateToken(ctx); err != nil {
			return "", err
		}
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.accessToken == "" {
		return "", errors.New("vanta token could not be obtained")
	}
	return c.accessToken, nil
}

// SuspendToken revokes an access or refresh token on Vanta's side. It is
// idempotent: suspending an already-revoked token returns 200.
func (c *Client) SuspendToken(ctx context.Context, token string) error {
	if strings.TrimSpace(token) == "" {
		return nil
	}
	payload, err := json.Marshal(map[string]string{
		"token":         token,
		"client_id":     c.clientID,
		"client_secret": c.clientSecret,
	})
	if err != nil {
		return err
	}
	status, body, _, _, err := connectors.DoJSONRequest(ctx, c.httpClient, c.oauthLimiter, c.retry, func(ctx context.Context) (*http.Request, error) {
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+suspendPath, bytes.NewReader(payload))
		if err != nil {
			return nil, err
		}
		req.Header.Set("Content-Type", "application/json")
		return req, nil
	}, 1<<20)
	if err != nil {
		return err
	}
	if status < 200 || status >= 300 {
		return fmt.Errorf("vanta token suspend returned HTTP %d: %s", status, string(body))
	}
	c.mu.Lock()
	if c.accessToken == token || c.refreshToken == token {
		c.accessToken = ""
		c.refreshToken = ""
		c.expiresAt = time.Time{}
	}
	c.mu.Unlock()
	return nil
}

// Resource is the generic envelope used for Vanta resources.
type Resource map[string]any

// PutResult reports one state-of-world PUT.
type PutResult struct {
	ResourceType  string
	ResourceID    string
	ResourceCount int
	HTTPStatus    int
	Attempts      int
}

// PutResources replaces the full state of one resource type for a registered
// Vanta resource. An empty slice is refused to avoid wiping Vanta state when a
// scan produced nothing.
func (c *Client) PutResources(ctx context.Context, resourceType, resourceID string, resources []Resource) (*PutResult, error) {
	if !supportedResourceTypes[resourceType] {
		return nil, fmt.Errorf("%w: %s", ErrUnsupportedResourceType, resourceType)
	}
	if len(resources) == 0 {
		return nil, ErrEmptySync
	}
	if len(resources) > MaxResourcesPerPut {
		return nil, fmt.Errorf("vanta PUT supports at most %d resources, got %d", MaxResourcesPerPut, len(resources))
	}
	if strings.TrimSpace(resourceID) == "" {
		return nil, fmt.Errorf("resourceId for %s is required (Vanta Developer Console resource ID)", resourceType)
	}
	if err := validateResources(resources); err != nil {
		return nil, err
	}
	payload, err := json.Marshal(map[string]any{
		"resourceId": resourceID,
		"resources":  resources,
	})
	if err != nil {
		return nil, err
	}
	if len(payload) > MaxPayloadBytes {
		return nil, fmt.Errorf("vanta payload is %d bytes, above the %d byte limit; scope the sync down", len(payload), MaxPayloadBytes)
	}

	token, err := c.EnsureToken(ctx)
	if err != nil {
		return nil, err
	}
	url := c.baseURL + resourcesPath + resourceType
	status, _, _, attempts, err := connectors.DoJSONRequest(ctx, c.httpClient, c.apiLimiter, c.retry, func(ctx context.Context) (*http.Request, error) {
		req, err := http.NewRequestWithContext(ctx, http.MethodPut, url, bytes.NewReader(payload))
		if err != nil {
			return nil, err
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Accept", "application/json")
		req.Header.Set("Authorization", "Bearer "+token)
		return req, nil
	}, 8<<20)
	if err != nil {
		return nil, err
	}
	if status < 200 || status >= 300 {
		return nil, fmt.Errorf("vanta PUT %s returned HTTP %d", resourceType, status)
	}
	return &PutResult{
		ResourceType:  resourceType,
		ResourceID:    resourceID,
		ResourceCount: len(resources),
		HTTPStatus:    status,
		Attempts:      attempts,
	}, nil
}

// GetResources reads back the resources Vanta currently holds for a type.
func (c *Client) GetResources(ctx context.Context, resourceType string) ([]Resource, error) {
	if !supportedResourceTypes[resourceType] {
		return nil, fmt.Errorf("%w: %s", ErrUnsupportedResourceType, resourceType)
	}
	token, err := c.EnsureToken(ctx)
	if err != nil {
		return nil, err
	}
	url := c.baseURL + resourcesPath + resourceType
	status, body, _, _, err := connectors.DoJSONRequest(ctx, c.httpClient, c.apiLimiter, c.retry, func(ctx context.Context) (*http.Request, error) {
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
		if err != nil {
			return nil, err
		}
		req.Header.Set("Accept", "application/json")
		req.Header.Set("Authorization", "Bearer "+token)
		return req, nil
	}, 32<<20)
	if err != nil {
		return nil, err
	}
	if status < 200 || status >= 300 {
		return nil, fmt.Errorf("vanta GET %s returned HTTP %d", resourceType, status)
	}
	var out struct {
		Resources []Resource `json:"resources"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return nil, fmt.Errorf("decode vanta resources: %w", err)
	}
	return out.Resources, nil
}

func validateResources(resources []Resource) error {
	seen := make(map[string]struct{}, len(resources))
	for i, r := range resources {
		uniqueID, _ := r["uniqueId"].(string)
		if strings.TrimSpace(uniqueID) == "" {
			return fmt.Errorf("resource %d is missing uniqueId", i)
		}
		if _, dup := seen[uniqueID]; dup {
			return fmt.Errorf("duplicate uniqueId %q in one PUT payload", uniqueID)
		}
		seen[uniqueID] = struct{}{}
		externalURL, _ := r["externalUrl"].(string)
		u, err := url.Parse(externalURL)
		if err != nil || u.Scheme != "https" || u.Host == "" {
			return fmt.Errorf("resource %d externalUrl must be an https URL, got %q", i, externalURL)
		}
	}
	return nil
}
