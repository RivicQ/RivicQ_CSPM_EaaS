// Package ibmconnectors implements metadata-only adapters for IBM products.
//
// Implemented adapters: IBM Key Protect (key metadata) and IBM QRadar (offense
// metadata). Guardium Key Lifecycle Manager, Guardium Data Protection, Security
// Verify and Instana are listed as planned in internal/connectors/catalog.go.
// No adapter in this package requests or returns key material.
package ibmconnectors

import (
	"net/http"
	"time"

	"github.com/rivic-q/cryptobom-saas/internal/connectors"
)

// Options tune HTTP behaviour for IBM adapters.
type Options struct {
	HTTPClient         *http.Client
	Retry              connectors.RetryPolicy
	RateLimitPerMinute int
	Timeout            time.Duration
}

func (o Options) client() *http.Client {
	if o.HTTPClient != nil {
		return o.HTTPClient
	}
	timeout := o.Timeout
	if timeout <= 0 {
		timeout = 30 * time.Second
	}
	return &http.Client{Timeout: timeout}
}

func (o Options) retryPolicy() (connectors.RetryPolicy, int) {
	retry := o.Retry
	if retry.MaxAttempts == 0 {
		retry = connectors.DefaultRetryPolicy
	}
	limit := o.RateLimitPerMinute
	if limit == 0 {
		limit = 60
	}
	return retry, limit
}
