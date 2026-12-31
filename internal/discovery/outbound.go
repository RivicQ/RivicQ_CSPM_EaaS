package discovery

import (
	"fmt"
	"net"
	"net/http"
	"net/url"
	"strings"
	"syscall"
	"time"
)

// OutboundURL joins a caller-supplied API endpoint and a fixed path. The
// endpoint must be a plain https address that the policy allows.
func (p TargetPolicy) OutboundURL(endpoint, path string) (string, error) {
	u, err := url.Parse(strings.TrimSpace(endpoint))
	if err != nil || u.Scheme != "https" || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" {
		return "", fmt.Errorf("%w: endpoint must be a plain https address", ErrTargetBlocked)
	}
	if err := p.validateNetworkTarget(u.Host); err != nil {
		return "", err
	}
	return "https://" + u.Host + strings.TrimRight(u.EscapedPath(), "/") + path, nil
}

// OutboundClient calls caller-supplied addresses. It checks the address at
// connect time, so a DNS answer that changes after validation cannot reach an
// internal service, and it never follows a redirect with the caller's API key.
func (p TargetPolicy) OutboundClient(timeout time.Duration) *http.Client {
	transport := http.DefaultTransport.(*http.Transport).Clone()
	if !p.AllowPrivateNetworks {
		dialer := &net.Dialer{Timeout: 10 * time.Second, Control: func(_, address string, _ syscall.RawConn) error {
			host, _, err := net.SplitHostPort(address)
			if err != nil || isBlockedIP(net.ParseIP(host)) {
				return fmt.Errorf("%w: address %s is not a permitted destination", ErrTargetBlocked, address)
			}
			return nil
		}}
		transport.DialContext = dialer.DialContext
		transport.Proxy = nil // the check above must see the real destination
	}
	return &http.Client{
		Timeout:       timeout,
		Transport:     transport,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
}
