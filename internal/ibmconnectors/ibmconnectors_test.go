package ibmconnectors

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/rivic-q/cryptobom-saas/internal/connectors"
)

func fastOptions() Options {
	return Options{
		Retry:              connectors.RetryPolicy{MaxAttempts: 2, BaseDelay: time.Millisecond, MaxDelay: 5 * time.Millisecond},
		RateLimitPerMinute: 60000,
	}
}

func TestKeyProtectListsMetadataOnlyAndNeverRequestsPayload(t *testing.T) {
	var tokenCalls, listCalls int32
	var lastAuth, lastInstance, lastPath string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.URL.Path == "/identity/token":
			atomic.AddInt32(&tokenCalls, 1)
			body, _ := io.ReadAll(r.Body)
			if !strings.Contains(string(body), "grant_type=urn%3Aibm%3Aparams%3Aoauth%3Agrant-type%3Aapikey") || !strings.Contains(string(body), "apikey=test-api-key") {
				t.Errorf("unexpected IAM form: %s", body)
			}
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"access_token":"iam_tok","expires_in":3600,"token_type":"Bearer"}`))
		case r.URL.Path == "/api/v2/keys":
			atomic.AddInt32(&listCalls, 1)
			lastAuth = r.Header.Get("Authorization")
			lastInstance = r.Header.Get("bluemix-instance")
			lastPath = r.URL.RequestURI()
			if q := r.URL.Query(); q.Get("offset") != "0" || (q.Get("limit") != "100" && q.Get("limit") != "1") {
				t.Errorf("unexpected query: %s", r.URL.RawQuery)
			}
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{
				"metadata":{"collectionType":"application/vnd.ibm.kms.key+json","collectionTotal":2},
				"resources":[
					{"id":"k1","name":"payments-root","type":"root_key","state":"Active","algorithmType":"AES256","keyRingID":"default","extractable":false,"creationDate":"2026-01-02T03:04:05Z","rotation":{"enabled":true,"interval":12},"keyVersion":{"id":"kv1"},"payload":"SUPER-SECRET-KEY-MATERIAL"},
					{"id":"k2","name":"tls-key","type":"private_key","state":"Active","algorithmType":"RSA2048","keyRingID":"tls","extractable":true}
				]
			}`))
		default:
			t.Errorf("unexpected request: %s %s", r.Method, r.URL.Path)
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	cfg := KeyProtectConfig{
		APIKey: "test-api-key", InstanceID: "inst-123", BaseURL: srv.URL, IAMURL: srv.URL, Options: fastOptions(),
	}
	cfg.HTTPClient = srv.Client()
	client, err := NewKeyProtectClient(cfg)
	if err != nil {
		t.Fatalf("new client: %v", err)
	}
	keys, err := client.ListKeys(context.Background(), 0)
	if err != nil {
		t.Fatalf("list keys: %v", err)
	}
	if len(keys) != 2 {
		t.Fatalf("keys = %d", len(keys))
	}
	if lastAuth != "Bearer iam_tok" || lastInstance != "inst-123" {
		t.Fatalf("headers wrong: auth=%q instance=%q", lastAuth, lastInstance)
	}
	if !strings.HasPrefix(lastPath, "/api/v2/keys") {
		t.Fatalf("unexpected path %q", lastPath)
	}
	if keys[0].AlgorithmType != "AES256" || !keys[0].RotationOn || keys[0].RotationDays != 12 || keys[0].KeyVersionID != "kv1" {
		t.Fatalf("metadata not mapped: %+v", keys[0])
	}
	// The response contained a payload field; the typed metadata must not carry it.
	raw, _ := json.Marshal(keys)
	if strings.Contains(string(raw), "SUPER-SECRET-KEY-MATERIAL") || strings.Contains(string(raw), "payload") {
		t.Fatalf("key material leaked into metadata: %s", raw)
	}
	// Second call reuses the cached IAM token.
	if _, err := client.ListKeys(context.Background(), 1); err != nil {
		t.Fatalf("limited list: %v", err)
	}
	if atomic.LoadInt32(&tokenCalls) != 1 {
		t.Fatalf("IAM token requested %d times, want 1", tokenCalls)
	}
	if atomic.LoadInt32(&listCalls) != 2 {
		t.Fatalf("list calls = %d", listCalls)
	}
}

func TestKeyProtectHealthFailureSurfacesHonestly(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/identity/token" {
			_, _ = w.Write([]byte(`{"access_token":"iam_tok","expires_in":3600}`))
			return
		}
		w.WriteHeader(http.StatusForbidden)
		_, _ = w.Write([]byte(`{"message":"insufficient permissions"}`))
	}))
	defer srv.Close()
	cfg := KeyProtectConfig{APIKey: "k", InstanceID: "i", BaseURL: srv.URL, IAMURL: srv.URL, Options: fastOptions()}
	cfg.HTTPClient = srv.Client()
	client, err := NewKeyProtectClient(cfg)
	if err != nil {
		t.Fatal(err)
	}
	if err := client.Health(context.Background()); err == nil {
		t.Fatal("expected health failure to be returned")
	}
}

func TestKeyProtectValidation(t *testing.T) {
	if _, err := NewKeyProtectClient(KeyProtectConfig{InstanceID: "i", Region: "eu-de"}); err == nil {
		t.Fatal("accepted missing api key")
	}
	if _, err := NewKeyProtectClient(KeyProtectConfig{APIKey: "k", InstanceID: "i"}); err == nil {
		t.Fatal("accepted missing region and base URL")
	}
	if _, err := NewKeyProtectClient(KeyProtectConfig{APIKey: "k", InstanceID: "i", BaseURL: "http://kms.cloud.ibm.com"}); err == nil {
		t.Fatal("accepted insecure non-local base URL")
	}
}

func TestQRadarReadsOffenseMetadataWithSECHeader(t *testing.T) {
	var gotSEC, gotVersion string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/siem/offenses" {
			t.Errorf("unexpected path %s", r.URL.Path)
			http.NotFound(w, r)
			return
		}
		gotSEC = r.Header.Get("SEC")
		gotVersion = r.Header.Get("Version")
		if !strings.Contains(r.URL.RawQuery, "range=0-1") {
			t.Errorf("range not passed: %s", r.URL.RawQuery)
		}
		_, _ = w.Write([]byte(`[
			{"id": 42, "description":"Suspicious TLS handshake", "offense_type":2, "offense_source":"10.0.0.5", "severity":8, "magnitude":70, "status":"OPEN", "start_time":1767225600000, "last_updated_time":1767312000000, "assigned_to":"analyst@example.com", "categories":["Security"], "event_count":12, "flow_count":3},
			{"id":"43", "description":"Weak cipher", "severity":5, "status":"OPEN"}
		]`))
	}))
	defer srv.Close()

	client, err := NewQRadarClient(QRadarConfig{Host: srv.URL, APIToken: "sec-token", Options: fastOptions()})
	if err != nil {
		t.Fatal(err)
	}
	client.httpClient = srv.Client()
	offenses, err := client.ListOffenses(context.Background(), 2)
	if err != nil {
		t.Fatalf("list offenses: %v", err)
	}
	if gotSEC != "sec-token" || gotVersion != "19.0" {
		t.Fatalf("headers wrong: SEC=%q Version=%q", gotSEC, gotVersion)
	}
	if len(offenses) != 2 || offenses[0].ID != 42 || offenses[1].ID != 43 {
		t.Fatalf("offenses = %+v", offenses)
	}
	if offenses[0].StartTime == nil || offenses[0].StartTime.UTC().Year() != 2026 {
		t.Fatalf("start_time not converted from epoch ms: %v", offenses[0].StartTime)
	}
	if offenses[0].EventCount != 12 || offenses[0].AssignedTo != "analyst@example.com" {
		t.Fatalf("metadata not mapped: %+v", offenses[0])
	}
	// Second entry omitted the timestamp: must stay nil, not become 1970.
	if offenses[1].StartTime != nil {
		t.Fatalf("missing timestamp decoded as %v", offenses[1].StartTime)
	}
}

func TestQRadarValidation(t *testing.T) {
	if _, err := NewQRadarClient(QRadarConfig{APIToken: "x"}); err == nil {
		t.Fatal("accepted missing host")
	}
	if _, err := NewQRadarClient(QRadarConfig{Host: "https://qradar.example.com"}); err == nil {
		t.Fatal("accepted missing token")
	}
	if _, err := NewQRadarClient(QRadarConfig{Host: "https://qradar.example.com", APIToken: "x", APIVersion: "../bad"}); err == nil {
		t.Fatal("accepted invalid api version")
	}
	if _, err := NewQRadarClient(QRadarConfig{Host: "http://qradar.example.com", APIToken: "x"}); err == nil {
		t.Fatal("accepted insecure non-local host")
	}
}
