package enterprise

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/rivic-q/cryptobom-saas/internal/connectors"
	"github.com/rivic-q/cryptobom-saas/internal/ibmconnectors"
	"github.com/rivic-q/cryptobom-saas/internal/vanta"
)

func TestPrepareVantaConnectorDefaults(t *testing.T) {
	n, err := prepareConnector("vanta", connectorFields{
		Name:         "Vanta production",
		ClientID:     "vci_client_123456",
		ClientSecret: "super-secret-value",
	})
	if err != nil {
		t.Fatalf("prepareConnector: %v", err)
	}
	if n.Environment != vanta.EnvironmentPrivate {
		t.Fatalf("expected private environment, got %q", n.Environment)
	}
	if n.BaseURL != vanta.DefaultBaseURL {
		t.Fatalf("expected default base URL, got %q", n.BaseURL)
	}
	if n.Config.ExternalURLBase != vanta.DefaultExternalURLBase {
		t.Fatalf("expected default external URL base, got %q", n.Config.ExternalURLBase)
	}
	if len(n.Config.Scopes) != 2 {
		t.Fatalf("expected least-privilege default scopes, got %v", n.Config.Scopes)
	}
	creds, ok := n.Credentials.(*vantaCredentials)
	if !ok || creds.ClientID != "vci_client_123456" || creds.ClientSecret != "super-secret-value" {
		t.Fatalf("unexpected credentials: %#v", n.Credentials)
	}
	if n.Hint == "" || strings.Contains(n.Hint, "super-secret-value") {
		t.Fatalf("hint must never expose the secret: %q", n.Hint)
	}
	cfg, err := n.configJSON()
	if err != nil {
		t.Fatalf("configJSON: %v", err)
	}
	if strings.Contains(string(cfg), "super-secret-value") || strings.Contains(string(cfg), "vci_client_123456") {
		t.Fatalf("config JSON leaked credentials: %s", cfg)
	}
}

func TestPrepareVantaValidation(t *testing.T) {
	cases := []struct {
		name string
		in   connectorFields
		want string
	}{
		{
			name: "missing name",
			in:   connectorFields{ClientID: "id", ClientSecret: "secret"},
			want: "name is required",
		},
		{
			name: "missing client secret",
			in:   connectorFields{Name: "v", ClientID: "id"},
			want: "client_secret is required",
		},
		{
			name: "unsupported scope",
			in: connectorFields{
				Name: "v", ClientID: "id", ClientSecret: "secret",
				Scopes: []string{vanta.ScopeWriteResource, "admin:everything"},
			},
			want: "unsupported vanta scope",
		},
		{
			name: "missing write scope",
			in: connectorFields{
				Name: "v", ClientID: "id", ClientSecret: "secret",
				Scopes: []string{vanta.ScopeReadResource},
			},
			want: "must include",
		},
		{
			name: "public custom resource",
			in: connectorFields{
				Name: "v", Environment: "public", ClientID: "id", ClientSecret: "secret",
				ResourceIDs: map[string]string{vanta.ResourceCustomResource: "res_123"},
			},
			want: "only available for private",
		},
		{
			name: "http external base",
			in: connectorFields{
				Name: "v", ClientID: "id", ClientSecret: "secret",
				ExternalURLBase: "http://rivicq.example.com",
			},
			want: "external_url_base must be an https URL",
		},
		{
			name: "http base URL",
			in: connectorFields{
				Name: "v", ClientID: "id", ClientSecret: "secret",
				BaseURL: "http://api.vanta.example.com",
			},
			want: "must use https",
		},
		{
			name: "unknown resource type",
			in: connectorFields{
				Name: "v", ClientID: "id", ClientSecret: "secret",
				ResourceIDs: map[string]string{"made_up_type": "res_1"},
			},
			want: "unsupported vanta resource type",
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := prepareConnector("vanta", tc.in)
			if err == nil {
				t.Fatalf("expected error containing %q", tc.want)
			}
			if !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("expected error containing %q, got %q", tc.want, err.Error())
			}
		})
	}
}

func TestPrepareVantaPublicResourceRules(t *testing.T) {
	n, err := prepareConnector("vanta", connectorFields{
		Name: "v public", Environment: "public",
		ClientID: "id", ClientSecret: "secret",
		ResourceIDs: map[string]string{vanta.ResourceSecurityTask: "res_tasks"},
	})
	if err != nil {
		t.Fatalf("prepareConnector: %v", err)
	}
	if n.Environment != vanta.EnvironmentPublic {
		t.Fatalf("expected public environment, got %q", n.Environment)
	}
	types, err := vanta.SyncResourceTypes(n.Environment)
	if err != nil {
		t.Fatalf("SyncResourceTypes: %v", err)
	}
	for _, typ := range types {
		if typ == vanta.ResourceCustomResource {
			t.Fatal("public sync must never include custom_resource")
		}
	}
}

func TestPrepareIBMConnectors(t *testing.T) {
	kp, err := prepareConnector("ibm_key_protect", connectorFields{
		Name:       "Key Protect prod",
		APIKey:     "ibm-api-key-secret",
		InstanceID: "inst-123",
		Region:     "us-south",
	})
	if err != nil {
		t.Fatalf("key protect: %v", err)
	}
	if kp.BaseURL != "https://us-south.kms.cloud.ibm.com" {
		t.Fatalf("unexpected derived base URL %q", kp.BaseURL)
	}
	cfg, _ := json.Marshal(kp.Config)
	if strings.Contains(string(cfg), "ibm-api-key-secret") {
		t.Fatalf("key protect config leaked api key: %s", cfg)
	}
	if _, ok := kp.Credentials.(*keyProtectCredentials); !ok {
		t.Fatalf("unexpected key protect credential type %T", kp.Credentials)
	}

	qr, err := prepareConnector("ibm_qradar", connectorFields{
		Name:     "QRadar",
		Host:     "qradar.example.com",
		APIToken: "qradar-sec-token",
	})
	if err != nil {
		t.Fatalf("qradar: %v", err)
	}
	if qr.BaseURL != "https://qradar.example.com" {
		t.Fatalf("expected https host, got %q", qr.BaseURL)
	}
	if qr.Config.APIVersion != "19.0" {
		t.Fatalf("expected default api version 19.0, got %q", qr.Config.APIVersion)
	}
	qcfg, _ := json.Marshal(qr.Config)
	if strings.Contains(string(qcfg), "qradar-sec-token") {
		t.Fatalf("qradar config leaked token: %s", qcfg)
	}

	if _, err := prepareConnector("ibm_key_protect", connectorFields{
		Name: "kp", APIKey: "k", InstanceID: "i",
	}); err == nil {
		t.Fatal("expected error when neither region nor base_url is supplied")
	}
	if _, err := prepareConnector("ibm_qradar", connectorFields{
		Name: "qr", Host: "qradar.example.com",
	}); err == nil {
		t.Fatal("expected error when sec_token is missing")
	}
}

func TestPrepareConnectorRejectsUnimplementedProviders(t *testing.T) {
	for _, provider := range []string{"servicenow", "jira", "splunk", "made-up"} {
		if connectors.Implemented(provider) {
			t.Fatalf("%s should not be implemented in this build", provider)
		}
		if _, err := prepareConnector(provider, connectorFields{Name: "x"}); err == nil {
			t.Fatalf("expected %s registration to be rejected", provider)
		}
	}
}

func TestHashJSONIsDeterministic(t *testing.T) {
	a, err := hashJSON(map[string]any{"b": 2, "a": []int{1, 2}})
	if err != nil {
		t.Fatalf("hashJSON: %v", err)
	}
	b, _ := hashJSON(map[string]any{"a": []int{1, 2}, "b": 2})
	if a != b {
		t.Fatal("hash must not depend on map insertion order")
	}
	c, _ := hashJSON(map[string]any{"a": []int{1, 3}, "b": 2})
	if a == c {
		t.Fatal("different payloads must not share a hash")
	}
	if len(a) != 64 {
		t.Fatalf("expected sha256 hex length, got %d", len(a))
	}
}

func TestNormalizeMetadataHasNoPayloads(t *testing.T) {
	keys := normalizeKeyMetadata([]ibmconnectors.KeyMetadata{{
		ID: "key-1", Name: "prod-key", AlgorithmType: "AES256", State: "active",
		RotationOn: true, RotationDays: 90, KeyRingID: "default",
	}})
	if len(keys) != 1 {
		t.Fatalf("expected one key, got %d", len(keys))
	}
	if keys[0]["unique_id"] != "ibm-kp:key-1" {
		t.Fatalf("unexpected unique id %v", keys[0]["unique_id"])
	}
	raw, _ := json.Marshal(keys)
	for _, forbidden := range []string{"payload", "plaintext", "material", "value"} {
		if strings.Contains(string(raw), forbidden) {
			t.Fatalf("normalized key metadata must not contain %q: %s", forbidden, raw)
		}
	}

	offenses := normalizeOffenses([]ibmconnectors.Offense{{
		ID: 42, Description: "Suspicious login", OffenseType: 3, Severity: 7,
	}})
	if len(offenses) != 1 || offenses[0]["unique_id"] != "ibm-qradar:42" {
		t.Fatalf("unexpected offenses: %#v", offenses)
	}
}

func TestMaskHint(t *testing.T) {
	if got := maskHint("short"); got != "••••" {
		t.Fatalf("short secrets must be fully masked, got %q", got)
	}
	hint := maskHint("abcdefghijklmnop")
	if strings.Contains(hint, "efghijklmno") || !strings.HasPrefix(hint, "abc") || !strings.HasSuffix(hint, "op") {
		t.Fatalf("unexpected hint %q", hint)
	}
}

func TestConnectorViewNeverExposesCiphertext(t *testing.T) {
	row := &connectorRow{
		ID: "id-1", TenantID: "t1", Provider: "vanta", Name: "Vanta",
		Environment: "private", BaseURL: vanta.DefaultBaseURL,
		ConfigRaw:  []byte(`{"scopes":["connectors.self:write-resource"],"owner":"sec@example.com"}`),
		Ciphertext: "sealed-secret-ciphertext", Hint: "vci…56", Status: "active",
	}
	v := connectorView(row)
	raw, _ := json.Marshal(v)
	if strings.Contains(string(raw), "sealed-secret-ciphertext") {
		t.Fatalf("view leaked ciphertext: %s", raw)
	}
	if !v.CredentialSet || strings.Contains(string(raw), "client_secret") {
		t.Fatalf("unexpected credential flags: %s", raw)
	}
}
