package shared

import (
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

// ConnectorFinding is the metadata-only finding view handed to enterprise
// connectors. It is intentionally free of evidence payloads, secret values and
// raw file contents.
type ConnectorFinding struct {
	ID             string    `json:"id"`
	Fingerprint    string    `json:"fingerprint"`
	RuleID         string    `json:"rule_id"`
	Title          string    `json:"title"`
	Description    string    `json:"description"`
	Severity       string    `json:"severity"`
	Category       string    `json:"category"`
	CVE            string    `json:"cve,omitempty"`
	CVSS           float64   `json:"cvss,omitempty"`
	PackageName    string    `json:"package_name,omitempty"`
	PackageVersion string    `json:"package_version,omitempty"`
	Asset          string    `json:"asset"`
	FilePath       string    `json:"file_path,omitempty"`
	Remediation    string    `json:"remediation,omitempty"`
	Status         string    `json:"status"`
	QuantumSafe    *bool     `json:"quantum_safe,omitempty"`
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
}

// TenantConnectorFindings aggregates findings from the tenant's completed CBOM
// scans and GitHub content scans. The tenant comes from the authenticated
// request context; demo/synthetic scan results are excluded so they are never
// forwarded to a customer's external systems.
func TenantConnectorFindings(c *gin.Context) []ConnectorFinding {
	out := make([]ConnectorFinding, 0)

	// CBOM scan jobs (in-memory, tenant scoped).
	for _, job := range tenantScanList(c) {
		if job == nil || job.Status != "completed" || job.Result == nil {
			continue
		}
		completed := job.Result.CompletedAt
		if completed.IsZero() {
			completed = job.CreatedAt
		}
		for _, f := range job.Result.Findings {
			title := f.Title
			if strings.TrimSpace(title) == "" {
				title = f.FindingType
			}
			category := "crypto"
			lowerTitle := strings.ToLower(title + " " + f.FindingType)
			if strings.Contains(lowerTitle, "secret") {
				category = "secret"
			}
			qs := f.QuantumSafe
			out = append(out, ConnectorFinding{
				ID:          f.ID,
				Fingerprint: "cbom-" + f.ID,
				RuleID:      f.FindingType,
				Title:       title,
				Description: f.Description,
				Severity:    strings.ToLower(string(f.Severity)),
				Category:    category,
				Asset:       firstNonEmpty(f.TargetLabel, job.Target),
				FilePath:    f.Host,
				Remediation: f.Remediation,
				Status:      "new",
				QuantumSafe: &qs,
				CreatedAt:   completed,
				UpdatedAt:   completed,
			})
		}
	}

	// GitHub content scans: keep the latest completed scan per repository so
	// repeated scans do not duplicate findings.
	latest := map[string]*GHScanResult{}
	order := []string{}
	for _, job := range listGHScanJobsForTenant(requestTenant(c)) {
		if job == nil || job.Demo {
			continue
		}
		for i := range job.Results {
			r := &job.Results[i]
			if r.Status != "" && r.Status != "completed" && r.Status != "success" {
				continue
			}
			if r.Demo {
				continue
			}
			key := r.Repo
			prev, ok := latest[key]
			if !ok {
				order = append(order, key)
				copied := *r
				latest[key] = &copied
				continue
			}
			if r.ScannedAt > prev.ScannedAt {
				copied := *r
				latest[key] = &copied
			}
		}
	}
	for _, repo := range order {
		r := latest[repo]
		ts := parseScanTime(r.ScannedAt)
		for _, f := range r.CryptoFindings {
			if f.Demo {
				continue
			}
			category := "crypto"
			rt := strings.ToLower(f.RuleID + " " + f.FindingType)
			switch {
			case strings.Contains(rt, "secret"):
				category = "secret"
			case f.CVE != "" || strings.Contains(rt, "sca") || strings.Contains(rt, "advisory") || strings.Contains(rt, "dependency"):
				category = "sca"
			}
			qs := f.QuantumSafe
			title := f.Description
			if title == "" {
				title = f.RuleID
			}
			if len(title) > 120 {
				title = title[:120]
			}
			out = append(out, ConnectorFinding{
				ID:          f.ID,
				Fingerprint: f.Fingerprint,
				RuleID:      f.RuleID,
				Title:       title,
				Description: f.Description,
				Severity:    strings.ToLower(f.Severity),
				Category:    category,
				CVE:         f.CVE,
				Asset:       repo,
				FilePath:    f.FilePath,
				Remediation: f.Remediation,
				Status:      "new",
				QuantumSafe: &qs,
				CreatedAt:   ts,
				UpdatedAt:   ts,
			})
		}
	}
	return out
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if strings.TrimSpace(v) != "" {
			return v
		}
	}
	return ""
}

func parseScanTime(raw string) time.Time {
	if raw == "" {
		return time.Time{}
	}
	if t, err := time.Parse(time.RFC3339, raw); err == nil {
		return t
	}
	if t, err := time.Parse(time.RFC3339Nano, raw); err == nil {
		return t
	}
	return time.Time{}
}
