package vanta

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"net/url"
	"sort"
	"strings"
	"time"
)

// Vanta Build Integrations resource types used by RivicQ.
const (
	ResourceVulnerableComponent  = "vulnerable_component"
	ResourcePackageVulnerability = "package_vulnerability_connectors"
	ResourceSecret               = "secret"
	ResourceSecurityTask         = "security_task"
	ResourceCustomResource       = "custom_resource"
	EnvironmentPrivate           = "private"
	EnvironmentPublic            = "public"
	DefaultExternalURLBase       = "https://rivicq.com"
)

// Finding is the vendor-neutral view of a RivicQ finding used to build Vanta
// resources. It intentionally carries metadata only: never secret values or
// private key material.
type Finding struct {
	ID             string
	Fingerprint    string
	Title          string
	Description    string
	Severity       string
	RuleID         string
	Category       string
	CVE            string
	CVSS           float64
	PackageName    string
	PackageVersion string
	Asset          string
	FilePath       string
	Remediation    string
	Evidence       string
	Status         string
	ExternalURL    string
	CreatedAt      time.Time
	UpdatedAt      time.Time
	QuantumSafe    *bool
}

// BuildOptions controls the state-of-world payload.
type BuildOptions struct {
	Environment     string
	ExternalURLBase string
	// Owner is required by Vanta for secret resources. When empty security
	// findings in the "secret" category are skipped and reported in Notes.
	Owner       string
	Assignees   []string
	Creator     string
	GeneratedAt time.Time
}

// BuildResult groups resources by Vanta resource type plus transparency notes.
type BuildResult struct {
	Resources map[string][]Resource `json:"resources"`
	Skipped   map[string]int        `json:"skipped"`
	Notes     []string              `json:"notes"`
}

// NormalizeEnvironment maps operator input onto private/public.
func NormalizeEnvironment(v string) (string, error) {
	switch strings.ToLower(strings.TrimSpace(v)) {
	case "", "private", "single_tenant", "single-tenant":
		return EnvironmentPrivate, nil
	case "public", "marketplace":
		return EnvironmentPublic, nil
	default:
		return "", fmt.Errorf("unsupported vanta environment %q (use private or public)", v)
	}
}

// BuildPayload converts findings into Vanta Build Integrations resources.
// custom_resource is only built for private integrations, which is the only
// distribution Vanta allows for custom resources.
func BuildPayload(findings []Finding, opts BuildOptions) (BuildResult, error) {
	env, err := NormalizeEnvironment(opts.Environment)
	if err != nil {
		return BuildResult{}, err
	}
	base := strings.TrimRight(strings.TrimSpace(opts.ExternalURLBase), "/")
	if base == "" {
		base = DefaultExternalURLBase
	}
	u, err := url.Parse(base)
	if err != nil || u.Scheme != "https" || u.Host == "" {
		return BuildResult{}, errors.New("external_url_base must be an https URL")
	}
	now := opts.GeneratedAt.UTC()
	if now.IsZero() {
		now = time.Now().UTC()
	}
	creator := strings.TrimSpace(opts.Creator)
	if creator == "" {
		creator = "RivicQ CSPM"
	}
	result := BuildResult{
		Resources: map[string][]Resource{},
		Skipped:   map[string]int{},
	}
	notes := map[string]bool{}
	addNote := func(n string) {
		if !notes[n] {
			notes[n] = true
			result.Notes = append(result.Notes, n)
		}
	}

	componentIDs := map[string]string{}
	for _, f := range findings {
		uid := findingUID(f)
		if uid == "" {
			result.Skipped["invalid"]++
			continue
		}
		status := strings.ToLower(strings.TrimSpace(f.Status))
		closed := status == "resolved" || status == "closed" || status == "ignored"
		external := resourceExternalURL(f, base, uid)
		created := nonZeroTime(f.CreatedAt, now)
		updated := nonZeroTime(f.UpdatedAt, created)
		category := strings.ToLower(strings.TrimSpace(f.Category))
		severity := strings.ToLower(strings.TrimSpace(f.Severity))
		title := strings.TrimSpace(f.Title)
		if title == "" {
			title = f.RuleID
		}
		if title == "" {
			title = "RivicQ finding " + uid
		}
		asset := strings.TrimSpace(f.Asset)
		if asset == "" {
			asset = "rivicq-estate"
		}

		// Security tasks mirror the remediation workflow for every finding,
		// including closed ones so Vanta can retire tasks.
		taskState := "OPEN"
		task := Resource{
			"displayName":      truncate(title, 200),
			"uniqueId":         "rivicq-task-" + uid,
			"externalUrl":      external,
			"taskId":           uid,
			"taskTitle":        truncate(title, 200),
			"createdTimestamp": created.Format(time.RFC3339),
			"taskState":        taskState,
			"priority":         vantaPriority(severity),
			"assignees":        stringSliceOrEmpty(opts.Assignees),
			"creator":          creator,
			"labels":           taskLabels(f, severity),
			"updatedTimestamp": updated.Format(time.RFC3339),
		}
		if closed {
			task["taskState"] = "CLOSED"
			task["closedTimestamp"] = updated.Format(time.RFC3339)
		}
		result.Resources[ResourceSecurityTask] = append(result.Resources[ResourceSecurityTask], task)

		if closed {
			// Resolved resources are omitted so Vanta's state-of-world sync
			// removes them instead of reporting them as still present.
			continue
		}

		cve := strings.TrimSpace(f.CVE)
		if cve != "" {
			componentUID := "rivicq-component-" + hashString(asset+"|"+f.PackageName)
			componentIDs[componentUID] = componentUID
			result.Resources[ResourceVulnerableComponent] = append(result.Resources[ResourceVulnerableComponent], Resource{
				"displayName":        truncate(asset, 200),
				"uniqueId":           componentUID,
				"externalUrl":        external,
				"collectedTimestamp": updated.Format(time.RFC3339),
				"name":               truncate(asset, 200),
				"description":        truncate(descriptionOr(f, "Component with vulnerable dependencies"), 1000),
				"targetType":         targetTypeFor(f),
			})
			if strings.TrimSpace(f.PackageName) != "" {
				pkgVersion := strings.TrimSpace(f.PackageVersion)
				sevScore := vantaSeverityScore(severity, f.CVSS)
				vuln := Resource{
					"displayName":                 truncate(f.PackageName+" "+pkgVersion+" ("+cve+")", 200),
					"uniqueId":                    "rivicq-vuln-" + uid,
					"externalUrl":                 external,
					"packageName":                 truncate(f.PackageName, 200),
					"packageVersion":              truncate(pkgVersion, 100),
					"severity":                    sevScore,
					"vulnerableComponentUniqueId": componentUID,
					"description":                 truncate(descriptionOr(f, cve+" affects "+f.PackageName), 2000),
					"isResolvable":                true,
					"remediationInstructions":     truncate(remediationOr(f, "Upgrade to a patched version of "+f.PackageName+"."), 2000),
					"cveId":                       cve,
				}
				if f.CVSS > 0 {
					vuln["cvss3Score"] = f.CVSS
				}
				result.Resources[ResourcePackageVulnerability] = append(result.Resources[ResourcePackageVulnerability], vuln)
			} else {
				result.Skipped["package_metadata_missing"]++
				addNote("Findings with a CVE but no package name/version were synced as vulnerable components only.")
			}
		}

		if category == "secret" || strings.HasPrefix(f.RuleID, "secrets") {
			if strings.TrimSpace(opts.Owner) == "" {
				result.Skipped[ResourceSecret]++
				addNote("Secret findings were skipped because no owner is configured for the Vanta connector.")
			} else {
				result.Resources[ResourceSecret] = append(result.Resources[ResourceSecret], Resource{
					"displayName":      truncate(title, 200),
					"uniqueId":         "rivicq-secret-" + uid,
					"externalUrl":      external,
					"name":             truncate(title, 200),
					"description":      "Potential secret detected by RivicQ. Secret value is never transmitted.",
					"createdTimestamp": created.Format(time.RFC3339),
					"creator":          creator,
					"owner":            strings.TrimSpace(opts.Owner),
					"updatedTimestamp": updated.Format(time.RFC3339),
				})
			}
		}

		if env == EnvironmentPrivate {
			result.Resources[ResourceCustomResource] = append(result.Resources[ResourceCustomResource], Resource{
				"displayName": truncate(title, 200),
				"uniqueId":    "rivicq-crypto-" + uid,
				"externalUrl": external,
			})
		} else if cve == "" && category != "secret" {
			result.Skipped["public_non_vulnerability_finding"]++
			addNote("Public integrations receive vulnerability and secret resources only; crypto custom resources require a private integration.")
		}
	}

	// Deduplicate components by unique ID.
	if comps, ok := result.Resources[ResourceVulnerableComponent]; ok {
		seen := map[string]bool{}
		dedup := comps[:0]
		for _, c := range comps {
			id, _ := c["uniqueId"].(string)
			if seen[id] {
				continue
			}
			seen[id] = true
			dedup = append(dedup, c)
		}
		result.Resources[ResourceVulnerableComponent] = dedup
	}
	for k, v := range result.Resources {
		sort.SliceStable(v, func(i, j int) bool {
			a, _ := v[i]["uniqueId"].(string)
			b, _ := v[j]["uniqueId"].(string)
			return a < b
		})
		result.Resources[k] = v
	}
	sort.Strings(result.Notes)
	return result, nil
}

// SyncResourceTypes returns the resource types a sync should attempt for an
// environment, in deterministic order.
func SyncResourceTypes(env string) ([]string, error) {
	normalized, err := NormalizeEnvironment(env)
	if err != nil {
		return nil, err
	}
	types := []string{ResourceSecurityTask, ResourceVulnerableComponent, ResourcePackageVulnerability, ResourceSecret}
	if normalized == EnvironmentPrivate {
		types = append(types, ResourceCustomResource)
	}
	return types, nil
}

func findingUID(f Finding) string {
	if v := strings.TrimSpace(f.Fingerprint); v != "" {
		return v
	}
	if v := strings.TrimSpace(f.ID); v != "" {
		return v
	}
	if strings.TrimSpace(f.Title) == "" && strings.TrimSpace(f.RuleID) == "" {
		return ""
	}
	return hashString(f.RuleID + "|" + f.Title + "|" + f.Asset + "|" + f.FilePath)
}

func resourceExternalURL(f Finding, base, uid string) string {
	if raw := strings.TrimSpace(f.ExternalURL); raw != "" {
		if u, err := url.Parse(raw); err == nil && u.Scheme == "https" && u.Host != "" {
			return raw
		}
	}
	return base + "/findings/" + url.PathEscape(uid)
}

func targetTypeFor(f Finding) string {
	if strings.TrimSpace(f.FilePath) != "" || strings.TrimSpace(f.PackageName) != "" || strings.TrimSpace(f.Asset) != "" {
		return "CODE_REPOSITORY"
	}
	return "OTHER"
}

func vantaPriority(severity string) string {
	switch severity {
	case "critical":
		return "P0"
	case "high":
		return "P1"
	case "medium":
		return "P2"
	case "low":
		return "P3"
	default:
		return "P4"
	}
}

func vantaSeverityScore(severity string, cvss float64) float64 {
	if cvss > 0 {
		if cvss > 10 {
			return 10
		}
		return cvss
	}
	switch severity {
	case "critical":
		return 9.5
	case "high":
		return 8.0
	case "medium":
		return 5.5
	case "low":
		return 3.0
	default:
		return 1.0
	}
}

func taskLabels(f Finding, severity string) []string {
	labels := []string{"rivicq"}
	if severity != "" {
		labels = append(labels, severity)
	}
	if r := strings.TrimSpace(f.RuleID); r != "" {
		labels = append(labels, r)
	}
	if cve := strings.TrimSpace(f.CVE); cve != "" {
		labels = append(labels, cve)
	}
	return labels
}

func stringSliceOrEmpty(in []string) []string {
	if in == nil {
		return []string{}
	}
	out := make([]string, 0, len(in))
	for _, v := range in {
		if v = strings.TrimSpace(v); v != "" {
			out = append(out, v)
		}
	}
	return out
}

func descriptionOr(f Finding, fallback string) string {
	if strings.TrimSpace(f.Description) != "" {
		return f.Description
	}
	return fallback
}

func remediationOr(f Finding, fallback string) string {
	if strings.TrimSpace(f.Remediation) != "" {
		return f.Remediation
	}
	return fallback
}

func nonZeroTime(t, fallback time.Time) time.Time {
	if t.IsZero() {
		return fallback.UTC()
	}
	return t.UTC()
}

func truncate(s string, max int) string {
	if len(s) <= max {
		return s
	}
	if max <= 3 {
		return s[:max]
	}
	return s[:max-3] + "..."
}

func hashString(s string) string {
	sum := sha256.Sum256([]byte(s))
	return hex.EncodeToString(sum[:16])
}
