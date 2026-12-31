package discovery

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
)

func TestOutboundURL(t *testing.T) {
	p := DefaultTargetPolicy()
	got, err := p.OutboundURL("https://8.8.8.8/base/", "/api/v1/controls")
	require.NoError(t, err)
	require.Equal(t, "https://8.8.8.8/base/api/v1/controls", got)

	for _, bad := range []string{
		"", "http://8.8.8.8", "https://127.0.0.1", "https://169.254.169.254", "https://10.0.0.5",
		"https://user@8.8.8.8", "https://8.8.8.8/?next=", "https://8.8.8.8/#x", "https://metadata.google.internal", "file:///etc/passwd",
	} {
		_, err := p.OutboundURL(bad, "/api")
		require.Error(t, err, bad)
	}
}

func TestOutboundClientRefusesInternalAddressAtConnectTime(t *testing.T) {
	reached := false
	srv := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { reached = true }))
	defer srv.Close()

	resp, err := DefaultTargetPolicy().OutboundClient(5 * time.Second).Get(srv.URL)
	if resp != nil {
		_ = resp.Body.Close()
	}
	require.ErrorIs(t, err, ErrTargetBlocked)
	require.False(t, reached)
}
