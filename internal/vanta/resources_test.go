package vanta

import (
	"encoding/json"
	"strings"
	"testing"
	"time"
)

func sampleFindings() []Finding {
	created := time.Date(2026, 12, 1, 9, 0, 0, 0, time.UTC)
	updated := created.Add(24 * time.Hour)
	return []Finding{
		{
			ID: "f1", Fingerprint: "fp-sca-1", Title: "Vulnerable package openssl 3.0.1 (CVE-2026-0001)",
			Description: "Known vulnerability in openssl", Severity: "high", RuleID: "sca.cve",
			Category: "sca", CVE: "CVE-2026-0001", CVSS: 8.1, PackageName: "openssl", PackageVersion: "3.0.1",
			Asset: "payments-api", FilePath: "go.mod", Remediation: "Upgrade openssl to 3.0.9.",
			Status: "new", CreatedAt: created, UpdatedAt: updated,
		},
		{
			ID: "f2", Fingerprint: "fp-crypto-1", Title: "RSA-1024 signature",
			Description: "Weak key size", Severity: "critical", RuleID: "crypto.weak-rsa",
			Category: "crypto", Asset: "auth-service", FilePath: "signer.go", Status: "new",
			CreatedAt: created, UpdatedAt: updated,
		},
		{
			ID: "f3", Fingerprint: "fp-secret-1", Title: "Hardcoded AWS access key",
			Description: "Potential secret in config", Severity: "high", RuleID: "secrets-generic",
			Category: "secret", Asset: "billing", FilePath: "config.yaml", Status: "new",
			CreatedAt: created, UpdatedAt: updated,
		},
		{
			ID: "f4", Fingerprint: "fp-resolved-1", Title: "MD5 usage (fixed)",
			Description: "Resolved in latest commit", Severity: "medium", RuleID: "crypto.weak-hash.md5",
			Category: "crypto", Asset: "legacy", Status: "resolved",
			CreatedAt: created, UpdatedAt: updated,
		},
	}
}

func TestBuildPayloadPrivateIntegration(t *testing.T) {
	res, err := BuildPayload(sampleFindings(), BuildOptions{
		Environment:     EnvironmentPrivate,
		ExternalURLBase: "https://rivicq.com",
		Owner:           "security@example.com",
		Assignees:       []string{"security@example.com"},
	})
	if err != nil {
		t.Fatalf("build: %v", err)
	}
	if len(res.Resources[ResourceVulnerableComponent]) != 1 {
		t.Fatalf("vulnerable components = %d", len(res.Resources[ResourceVulnerableComponent]))
	}
	vulns := res.Resources[ResourcePackageVulnerability]
	if len(vulns) != 1 {
		t.Fatalf("package vulnerabilities = %d", len(vulns))
	}
	compUID := res.Resources[ResourceVulnerableComponent][0]["uniqueId"]
	if vulns[0]["vulnerableComponentUniqueId"] != compUID {
		t.Fatalf("package vulnerability does not reference component unique id")
	}
	if vulns[0]["packageName"] != "openssl" || vulns[0]["packageVersion"] != "3.0.1" || vulns[0]["cveId"] != "CVE-2026-0001" {
		t.Fatalf("unexpected package vulnerability: %v", vulns[0])
	}
	if vulns[0]["severity"] != 8.1 {
		t.Fatalf("severity = %v, want CVSS 8.1", vulns[0]["severity"])
	}
	if len(res.Resources[ResourceSecret]) != 1 || res.Resources[ResourceSecret][0]["owner"] != "security@example.com" {
		t.Fatalf("secret resource missing or unowned: %v", res.Resources[ResourceSecret])
	}
	if got := len(res.Resources[ResourceCustomResource]); got != 3 {
		t.Fatalf("private custom resources = %d, want 3 open findings", got)
	}
	tasks := res.Resources[ResourceSecurityTask]
	if len(tasks) != 4 {
		t.Fatalf("tasks = %d, want 4 (including closed)", len(tasks))
	}
	states := map[string]string{}
	for _, task := range tasks {
		states[task["taskId"].(string)] = task["taskState"].(string)
		if task["taskState"] == "CLOSED" && task["closedTimestamp"] == nil {
			t.Fatalf("closed task missing closedTimestamp")
		}
	}
	if states["fp-resolved-1"] != "CLOSED" || states["fp-sca-1"] != "OPEN" {
		t.Fatalf("unexpected task states: %v", states)
	}
}

func TestBuildPayloadPublicExcludesCustomResourcesAndNeverLeaksSecrets(t *testing.T) {
	findings := sampleFindings()
	res, err := BuildPayload(findings, BuildOptions{
		Environment:     EnvironmentPublic,
		ExternalURLBase: "https://rivicq.com",
	})
	if err != nil {
		t.Fatalf("build: %v", err)
	}
	if len(res.Resources[ResourceCustomResource]) != 0 {
		t.Fatalf("public integration must not receive custom_resource")
	}
	if len(res.Resources[ResourceSecret]) != 0 {
		t.Fatalf("secret findings without owner must be skipped")
	}
	if res.Skipped[ResourceSecret] != 1 {
		t.Fatalf("expected skipped secret count, got %v", res.Skipped)
	}
	raw, _ := json.Marshal(res)
	for _, forbidden := range []string{"AKIA", "BEGIN PRIVATE KEY", "client_secret"} {
		if strings.Contains(string(raw), forbidden) {
			t.Fatalf("payload leaked %q", forbidden)
		}
	}
}

func TestBuildPayloadStableAcrossRuns(t *testing.T) {
	opts := BuildOptions{Environment: EnvironmentPrivate, ExternalURLBase: "https://rivicq.com", Owner: "owner@example.com"}
	a, err := BuildPayload(sampleFindings(), opts)
	if err != nil {
		t.Fatal(err)
	}
	// Reverse input order: the state-of-world payload must not depend on it.
	f := sampleFindings()
	for i, j := 0, len(f)-1; i < j; i, j = i+1, j-1 {
		f[i], f[j] = f[j], f[i]
	}
	b, err := BuildPayload(f, opts)
	if err != nil {
		t.Fatal(err)
	}
	ja, _ := json.Marshal(a)
	jb, _ := json.Marshal(b)
	if string(ja) != string(jb) {
		t.Fatalf("payload is not deterministic across input order")
	}
}

func TestBuildPayloadRejectsNonHTTPSBaseAndBadEnvironment(t *testing.T) {
	if _, err := BuildPayload(sampleFindings(), BuildOptions{Environment: EnvironmentPrivate, ExternalURLBase: "http://rivicq.com"}); err == nil {
		t.Fatal("accepted http external base")
	}
	if _, err := BuildPayload(sampleFindings(), BuildOptions{Environment: "martian", ExternalURLBase: "https://rivicq.com"}); err == nil {
		t.Fatal("accepted unknown environment")
	}
}

func TestSyncResourceTypesFollowsEnvironment(t *testing.T) {
	priv, err := SyncResourceTypes("private")
	if err != nil {
		t.Fatal(err)
	}
	pub, err := SyncResourceTypes("public")
	if err != nil {
		t.Fatal(err)
	}
	hasCustom := func(types []string) bool {
		for _, t := range types {
			if t == ResourceCustomResource {
				return true
			}
		}
		return false
	}
	if !hasCustom(priv) || hasCustom(pub) {
		t.Fatalf("custom_resource gating wrong: priv=%v pub=%v", priv, pub)
	}
}
