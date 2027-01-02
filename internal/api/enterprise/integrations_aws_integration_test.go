//go:build integration

package enterprise

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/rivic-q/cryptobom-saas/internal/cloudposture"
)

func TestIntegrationAWSScanLifecycle(t *testing.T) {
	edb := integrationTestDB(t)
	integrationKey(t)
	r, _ := integrationTestRouter(edb)
	cloud := cloudCNCFTestRouter(edb)

	oldScan, oldVerify := awsPostureScan, awsPostureVerify
	t.Cleanup(func() { awsPostureScan, awsPostureVerify = oldScan, oldVerify })
	var seen cloudposture.AWSConfig
	awsPostureVerify = func(context.Context, cloudposture.AWSConfig) (string, error) { return "111122223333", nil }
	report := &cloudposture.Report{
		Provider: "aws", Account: "111122223333", Status: cloudposture.StatusPartial, CompletedAt: time.Now().UTC(),
		Summary:  cloudposture.Summary{Assets: 2, Findings: 1, High: 1, ChecksFailed: 1},
		Findings: []cloudposture.Finding{{ID: "f1", RuleID: "aws-rds-public", Severity: "high"}},
		Assets:   []cloudposture.Asset{{Type: "rds_instance", ID: "db"}, {Type: "kms_key", ID: "k"}},
		Checks:   []cloudposture.Check{{Service: "rds", Status: cloudposture.CheckOK}, {Service: "eks", Status: cloudposture.CheckDenied}},
	}
	awsPostureScan = func(_ context.Context, c cloudposture.AWSConfig) (*cloudposture.Report, error) {
		seen = c
		return report, nil
	}

	const secret = "super-secret-value"
	rec := integrationDo(t, r, http.MethodPost, "/api/v1/integrations/connectors", "tenant-a", "admin",
		`{"provider":"aws","name":"prod","access_key_id":"AKIAIOSFODNN7EXAMPLE","secret_access_key":"`+secret+`","regions":["eu-west-1"]}`)
	if rec.Code != http.StatusCreated || strings.Contains(rec.Body.String(), secret) || strings.Contains(rec.Body.String(), "AKIAIOSFODNN7EXAMPLE") {
		t.Fatalf("create = %d %s", rec.Code, rec.Body)
	}
	var created struct{ Connector struct{ ID string } }
	_ = json.Unmarshal(rec.Body.Bytes(), &created)
	path := "/api/v1/integrations/connectors/" + created.Connector.ID

	if rec = integrationDo(t, r, http.MethodGet, path+"/report", "tenant-a", "viewer", ""); rec.Code != http.StatusNotFound {
		t.Fatalf("report before scan = %d", rec.Code)
	}
	if rec = integrationDo(t, r, http.MethodPost, path+"/test", "tenant-a", "operator", ""); !strings.Contains(rec.Body.String(), "AWS account 111122223333") {
		t.Fatalf("test = %d %s", rec.Code, rec.Body)
	}
	rec = integrationDo(t, r, http.MethodPost, path+"/sync", "tenant-a", "operator", "{}")
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"status":"partial"`) {
		t.Fatalf("scan = %d %s", rec.Code, rec.Body)
	}
	if seen.SecretAccessKey != secret || seen.ExternalID != awsExternalID("tenant-a") || len(seen.Regions) != 1 {
		t.Fatalf("scan config = %+v", seen)
	}
	if rec = integrationDo(t, r, http.MethodGet, path+"/report", "tenant-a", "viewer", ""); !strings.Contains(rec.Body.String(), "aws-rds-public") {
		t.Fatalf("report = %d %s", rec.Code, rec.Body)
	}
	if rec = integrationDo(t, r, http.MethodGet, path+"/report", "tenant-b", "admin", ""); rec.Code != http.StatusNotFound {
		t.Fatalf("cross-tenant report = %d", rec.Code)
	}

	summary := func(tenant string) (out struct {
		Accounts  int            `json:"total_accounts"`
		Resources int            `json:"total_resources"`
		Findings  map[string]int `json:"security_findings"`
	}) {
		t.Helper()
		rec := doJSON(t, cloud, http.MethodGet, "/api/v1/cloud/resources/summary", tenant, "viewer", "")
		if rec.Code != http.StatusOK {
			t.Fatalf("summary = %d %s", rec.Code, rec.Body)
		}
		_ = json.Unmarshal(rec.Body.Bytes(), &out)
		return out
	}
	if s := summary("tenant-a"); s.Accounts != 1 || s.Resources != 2 || s.Findings["high"] != 1 {
		t.Fatalf("summary = %+v", s)
	}
	if s := summary("tenant-b"); s.Accounts != 0 || s.Resources != 0 {
		t.Fatalf("tenant-b summary = %+v", s)
	}

	// A scan that reads nothing, or fails, keeps the previous report.
	for name, scan := range map[string]func(context.Context, cloudposture.AWSConfig) (*cloudposture.Report, error){
		"unreadable": func(context.Context, cloudposture.AWSConfig) (*cloudposture.Report, error) {
			return &cloudposture.Report{Provider: "aws", Account: "111122223333", Checks: []cloudposture.Check{{Status: cloudposture.CheckDenied}}}, nil
		},
		"error": func(context.Context, cloudposture.AWSConfig) (*cloudposture.Report, error) {
			return nil, errors.New("key revoked")
		},
	} {
		awsPostureScan = scan
		rec = integrationDo(t, r, http.MethodPost, path+"/sync", "tenant-a", "operator", "{}")
		if !strings.Contains(rec.Body.String(), `"status":"failed"`) || summary("tenant-a").Resources != 2 {
			t.Fatalf("%s scan = %d %s", name, rec.Code, rec.Body)
		}
	}

	if rec = integrationDo(t, r, http.MethodDelete, path, "tenant-a", "admin", ""); rec.Code != http.StatusOK || summary("tenant-a").Resources != 0 {
		t.Fatalf("delete = %d %s", rec.Code, rec.Body)
	}
}
