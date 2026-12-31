package connectors

import (
	"context"
	"errors"
	"io"
	"math/rand"
	"net/http"
	"strconv"
	"sync"
	"time"
)

// RateLimiter is a context-aware token bucket. It is deliberately small: the
// vendor adapters only need "at most N requests per window" pacing.
type RateLimiter struct {
	mu       sync.Mutex
	interval time.Duration
	next     time.Time
}

// NewRateLimiter returns a limiter that permits perMinute requests per minute
// at an even pace. perMinute <= 0 disables limiting. Bursting is not supported,
// so the second argument is accepted for call compatibility and ignored.
func NewRateLimiter(perMinute int, _ int) *RateLimiter {
	if perMinute <= 0 {
		return &RateLimiter{}
	}
	interval := time.Minute / time.Duration(perMinute)
	if interval <= 0 {
		interval = time.Second
	}
	return &RateLimiter{interval: interval}
}

// Wait blocks until a token is available or ctx is done.
func (l *RateLimiter) Wait(ctx context.Context) error {
	if l == nil || l.interval == 0 {
		return nil
	}
	l.mu.Lock()
	now := time.Now()
	waitUntil := l.next
	if waitUntil.Before(now) {
		waitUntil = now
	}
	l.next = waitUntil.Add(l.interval)
	l.mu.Unlock()

	delay := time.Until(waitUntil)
	if delay <= 0 {
		return ctx.Err()
	}
	timer := time.NewTimer(delay)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-timer.C:
		return nil
	}
}

// RetryPolicy controls exponential backoff for retryable HTTP failures.
type RetryPolicy struct {
	MaxAttempts int
	BaseDelay   time.Duration
	MaxDelay    time.Duration
}

// DefaultRetryPolicy matches the vendor guidance for 429/5xx handling: a small
// number of attempts with doubling delay.
var DefaultRetryPolicy = RetryPolicy{
	MaxAttempts: 3,
	BaseDelay:   500 * time.Millisecond,
	MaxDelay:    8 * time.Second,
}

// Attempts returns the number of attempts to make (at least 1).
func (p RetryPolicy) Attempts() int {
	if p.MaxAttempts < 1 {
		return 1
	}
	return p.MaxAttempts
}

// retryableStatus reports whether a status code should be retried.
func retryableStatus(status int) bool {
	return status == http.StatusTooManyRequests || status == http.StatusRequestTimeout ||
		status == http.StatusBadGateway || status == http.StatusServiceUnavailable ||
		status == http.StatusGatewayTimeout || status >= 500
}

// backoffDelay computes the delay before attempt number attempt (1-based
// attempt that just failed). Retry-After is honoured when present; otherwise
// delay doubles with +/-20% jitter.
func backoffDelay(attempt int, resp *http.Response, policy RetryPolicy) time.Duration {
	if resp != nil {
		if v := resp.Header.Get("Retry-After"); v != "" {
			if seconds, err := strconv.Atoi(v); err == nil && seconds > 0 {
				d := time.Duration(seconds) * time.Second
				if d > 2*time.Minute {
					d = 2 * time.Minute
				}
				return d
			}
		}
	}
	base := policy.BaseDelay
	if base <= 0 {
		base = 500 * time.Millisecond
	}
	maxDelay := policy.MaxDelay
	if maxDelay <= 0 {
		maxDelay = 8 * time.Second
	}
	delay := base << (attempt - 1)
	if delay > maxDelay {
		delay = maxDelay
	}
	jitter := time.Duration(rand.Int63n(int64(delay/5) + 1))
	return delay - delay/10 + jitter
}

// HTTPError describes a non-2xx response from a vendor API.
type HTTPError struct {
	StatusCode int
	Body       string
}

func (e *HTTPError) Error() string {
	body := e.Body
	if len(body) > 300 {
		body = body[:300]
	}
	return "vendor API returned HTTP " + strconv.Itoa(e.StatusCode) + ": " + body
}

// DoJSONRequest executes an HTTP request with retries. The caller supplies a
// request factory so the body can be rebuilt for every attempt. The limiter is
// awaited before each attempt. The returned body is fully read and capped at
// maxResponseBytes.
func DoJSONRequest(
	ctx context.Context,
	client *http.Client,
	limiter *RateLimiter,
	policy RetryPolicy,
	makeReq func(ctx context.Context) (*http.Request, error),
	maxResponseBytes int64,
) (int, []byte, http.Header, int, error) {
	if client == nil {
		client = http.DefaultClient
	}
	if maxResponseBytes <= 0 {
		maxResponseBytes = 4 << 20
	}
	attempts := policy.Attempts()
	var lastErr error
	for attempt := 1; attempt <= attempts; attempt++ {
		if err := limiter.Wait(ctx); err != nil {
			return 0, nil, nil, attempt, err
		}
		req, err := makeReq(ctx)
		if err != nil {
			return 0, nil, nil, attempt, err
		}
		resp, err := client.Do(req)
		if err != nil {
			lastErr = err
			if attempt == attempts || ctx.Err() != nil {
				break
			}
			if !sleepCtx(ctx, backoffDelay(attempt, nil, policy)) {
				return 0, nil, nil, attempt, ctx.Err()
			}
			continue
		}
		body, readErr := io.ReadAll(io.LimitReader(resp.Body, maxResponseBytes))
		_ = resp.Body.Close()
		if readErr != nil {
			lastErr = readErr
			if attempt == attempts || ctx.Err() != nil {
				break
			}
			if !sleepCtx(ctx, backoffDelay(attempt, nil, policy)) {
				return 0, nil, nil, attempt, ctx.Err()
			}
			continue
		}
		if resp.StatusCode >= 200 && resp.StatusCode < 300 {
			return resp.StatusCode, body, resp.Header, attempt, nil
		}
		httpErr := &HTTPError{StatusCode: resp.StatusCode, Body: string(body)}
		if !retryableStatus(resp.StatusCode) {
			return resp.StatusCode, body, resp.Header, attempt, httpErr
		}
		lastErr = httpErr
		if attempt == attempts || ctx.Err() != nil {
			return resp.StatusCode, body, resp.Header, attempt, httpErr
		}
		if !sleepCtx(ctx, backoffDelay(attempt, resp, policy)) {
			return resp.StatusCode, body, resp.Header, attempt, ctx.Err()
		}
	}
	if lastErr == nil {
		lastErr = errors.New("request failed")
	}
	return 0, nil, nil, attempts, lastErr
}

func sleepCtx(ctx context.Context, d time.Duration) bool {
	if d <= 0 {
		return ctx.Err() == nil
	}
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-t.C:
		return true
	}
}
