package ibmconnectors

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/rivic-q/cryptobom-saas/internal/connectors"
)

// QRadarConfig configures the read-only QRadar SIEM client.
type QRadarConfig struct {
	// Host is the QRadar console base URL, for example
	// https://qradar.example.com. Scheme is added if omitted.
	Host       string
	APIToken   string
	APIVersion string
	Options
}

// Offense is the metadata subset of a QRadar offense kept by RivicQ.
type Offense struct {
	ID              int        `json:"id"`
	Description     string     `json:"description"`
	OffenseType     int        `json:"offense_type"`
	OffenseSource   string     `json:"offense_source"`
	Severity        int        `json:"severity"`
	Magnitude       int        `json:"magnitude"`
	Status          string     `json:"status"`
	StartTime       *time.Time `json:"start_time,omitempty"`
	LastUpdatedTime *time.Time `json:"last_updated_time,omitempty"`
	AssignedTo      string     `json:"assigned_to,omitempty"`
	Categories      []string   `json:"categories,omitempty"`
	EventCount      int        `json:"event_count"`
	FlowCount       int        `json:"flow_count"`
	ClosingReasonID int        `json:"closing_reason_id,omitempty"`
}

// QRadarClient reads offense metadata from the QRadar REST API.
type QRadarClient struct {
	baseURL    string
	apiToken   string
	apiVersion string
	httpClient *http.Client
	limiter    *connectors.RateLimiter
	retry      connectors.RetryPolicy
}

// NewQRadarClient validates configuration.
func NewQRadarClient(cfg QRadarConfig) (*QRadarClient, error) {
	host := strings.TrimSpace(cfg.Host)
	if host == "" {
		return nil, errors.New("qradar host is required")
	}
	if !strings.Contains(host, "://") {
		host = "https://" + host
	}
	host = strings.TrimRight(host, "/")
	if err := requireHTTPS(host); err != nil {
		return nil, fmt.Errorf("qradar host: %w", err)
	}
	if _, err := url.Parse(host); err != nil {
		return nil, errors.New("qradar host is not a valid URL")
	}
	if strings.TrimSpace(cfg.APIToken) == "" {
		return nil, errors.New("qradar sec_token is required")
	}
	version := strings.TrimSpace(cfg.APIVersion)
	if version == "" {
		version = "19.0"
	}
	if !validAPIVersion(version) {
		return nil, fmt.Errorf("invalid qradar api_version %q", version)
	}
	retry, limit := cfg.Options.retryPolicy()
	return &QRadarClient{
		baseURL:    host,
		apiToken:   cfg.APIToken,
		apiVersion: version,
		httpClient: cfg.Options.client(),
		limiter:    connectors.NewRateLimiter(limit, 1),
		retry:      retry,
	}, nil
}

// BaseURL returns the configured QRadar console base URL.
func (c *QRadarClient) BaseURL() string { return c.baseURL }

// ListOffenses reads offenses sorted by most recently updated. limit <= 0
// defaults to 50 and is capped at 500.
func (c *QRadarClient) ListOffenses(ctx context.Context, limit int) ([]Offense, error) {
	if limit <= 0 {
		limit = 50
	}
	if limit > 500 {
		limit = 500
	}
	endpoint := fmt.Sprintf("%s/api/siem/offenses?range=0-%d&sort=-last_updated_time", c.baseURL, limit-1)
	status, body, _, _, err := connectors.DoJSONRequest(ctx, c.httpClient, c.limiter, c.retry, func(ctx context.Context) (*http.Request, error) {
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
		if err != nil {
			return nil, err
		}
		req.Header.Set("SEC", c.apiToken)
		req.Header.Set("Version", c.apiVersion)
		req.Header.Set("Accept", "application/json")
		return req, nil
	}, 16<<20)
	if err != nil {
		return nil, err
	}
	if status < 200 || status >= 300 {
		return nil, fmt.Errorf("qradar offenses endpoint returned HTTP %d", status)
	}
	var raw []struct {
		ID              any      `json:"id"`
		Description     string   `json:"description"`
		OffenseType     int      `json:"offense_type"`
		OffenseSource   string   `json:"offense_source"`
		Severity        int      `json:"severity"`
		Magnitude       int      `json:"magnitude"`
		Status          string   `json:"status"`
		StartTime       *int64   `json:"start_time"`
		LastUpdatedTime *int64   `json:"last_updated_time"`
		AssignedTo      string   `json:"assigned_to"`
		Categories      []string `json:"categories"`
		EventCount      int      `json:"event_count"`
		FlowCount       int      `json:"flow_count"`
		ClosingReasonID int      `json:"closing_reason_id"`
	}
	if err := json.Unmarshal(body, &raw); err != nil {
		return nil, fmt.Errorf("decode qradar offenses: %w", err)
	}
	out := make([]Offense, 0, len(raw))
	for _, r := range raw {
		o := Offense{
			ID:              parseQRadarID(r.ID),
			Description:     r.Description,
			OffenseType:     r.OffenseType,
			OffenseSource:   r.OffenseSource,
			Severity:        r.Severity,
			Magnitude:       r.Magnitude,
			Status:          r.Status,
			AssignedTo:      r.AssignedTo,
			Categories:      r.Categories,
			EventCount:      r.EventCount,
			FlowCount:       r.FlowCount,
			ClosingReasonID: r.ClosingReasonID,
		}
		o.StartTime = qradarTime(r.StartTime)
		o.LastUpdatedTime = qradarTime(r.LastUpdatedTime)
		out = append(out, o)
	}
	return out, nil
}

// Health verifies the SEC token and API version with a minimal read.
func (c *QRadarClient) Health(ctx context.Context) error {
	_, err := c.ListOffenses(ctx, 1)
	return err
}

func qradarTime(v *int64) *time.Time {
	if v == nil || *v <= 0 {
		return nil
	}
	// QRadar timestamps are epoch milliseconds.
	t := time.UnixMilli(*v).UTC()
	return &t
}

func parseQRadarID(v any) int {
	switch t := v.(type) {
	case float64:
		return int(t)
	case string:
		n, _ := strconv.Atoi(t)
		return n
	default:
		return 0
	}
}

func validAPIVersion(v string) bool {
	for _, r := range v {
		if (r < '0' || r > '9') && r != '.' {
			return false
		}
	}
	return v != ""
}
