package enterprise

import (
	"reflect"
	"testing"
)

func TestPrepareAWS(t *testing.T) {
	const key, role = "AKIAIOSFODNN7EXAMPLE", "arn:aws:iam::111122223333:role/RivicQReadOnly"
	for name, tc := range map[string]struct {
		in connectorFields
		ok bool
	}{
		"key":       {connectorFields{AccessKeyID: key, SecretAccessKey: "s", Regions: []string{" EU-west-1 "}}, true},
		"role":      {connectorFields{RoleARN: role}, true},
		"no access": {connectorFields{}, false},
		"both":      {connectorFields{AccessKeyID: key, SecretAccessKey: "s", RoleARN: role}, false},
		"region":    {connectorFields{RoleARN: role, Regions: []string{"moon"}}, false},
	} {
		n, err := prepareConnector("aws", func() connectorFields { tc.in.Name = "a"; return tc.in }())
		if (err == nil) != tc.ok {
			t.Errorf("%s: err = %v", name, err)
		}
		if name == "key" && n != nil && !reflect.DeepEqual(n.Config.Regions, []string{"eu-west-1"}) {
			t.Errorf("regions = %v", n.Config.Regions)
		}
	}
}

func TestPatchAWSNeverKeepsBothKindsOfAccess(t *testing.T) {
	str := func(s string) *string { return &s }
	stored := awsCredentials{AccessKeyID: "AKIAOLD", SecretAccessKey: "old"}

	f := connectorFields{}
	patchAWS(&f, stored, connectorUpdateRequest{RoleARN: str("role"), SecretAccessKey: str("orphan")})
	if f.RoleARN != "role" || f.AccessKeyID != "" || f.SecretAccessKey != "" {
		t.Errorf("switch to role = %+v", f)
	}
	f = connectorFields{RoleARN: "role"}
	patchAWS(&f, awsCredentials{}, connectorUpdateRequest{AccessKeyID: str("AKIANEW"), SecretAccessKey: str("new")})
	if f.RoleARN != "" || f.AccessKeyID != "AKIANEW" || f.SecretAccessKey != "new" {
		t.Errorf("switch to key = %+v", f)
	}
	f = connectorFields{}
	patchAWS(&f, stored, connectorUpdateRequest{AccessKeyID: str("AKIANEW")})
	if f.SecretAccessKey != "" {
		t.Error("a new key ID kept the old secret")
	}
	f = connectorFields{}
	patchAWS(&f, stored, connectorUpdateRequest{Name: str("renamed")})
	if f.AccessKeyID != "AKIAOLD" || f.SecretAccessKey != "old" {
		t.Errorf("rename lost credentials: %+v", f)
	}
}

// Customers put this value in their AWS trust policy, so it must never change.
func TestAWSExternalIDIsStableAndPerTenant(t *testing.T) {
	if got := awsExternalID("a"); got != "rivicq-976c7600f260052ae21499f2fd26945e" {
		t.Errorf("external ID changed: %s", got)
	}
	if awsExternalID("a") == awsExternalID("b") {
		t.Error("two tenants share an external ID")
	}
}
