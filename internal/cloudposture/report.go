// Package cloudposture runs read-only security posture scans of a customer's
// AWS account, with an emphasis on cryptographic settings: keys, certificates, TLS policies and encryption at rest.
//
// The package never reads object contents, database rows, secret values or key
// material. A service that could not be read is reported as such in
// Report.Checks and makes the report partial; it is never presented as clean.
package cloudposture

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"sort"
	"strings"
	"sync"
	"time"
)

// Severity levels, highest first.
const (
	SeverityHigh   = "high"
	SeverityMedium = "medium"
	SeverityLow    = "low"
)

// Check statuses.
const (
	CheckOK     = "ok"
	CheckDenied = "denied"
	CheckError  = "error"
)

// Report statuses.
const (
	StatusComplete = "complete"
	StatusPartial  = "partial"
)

// maxConcurrency bounds parallel provider API calls so a scan does not exhaust
// the customer's API quota.
const maxConcurrency = 8

// Finding is one security issue on one cloud resource.
type Finding struct {
	ID           string `json:"id"`
	RuleID       string `json:"rule_id"`
	Provider     string `json:"provider"`
	Severity     string `json:"severity"`
	Title        string `json:"title"`
	Description  string `json:"description"`
	Resource     string `json:"resource"`
	ResourceType string `json:"resource_type"`
	Region       string `json:"region,omitempty"`
	Remediation  string `json:"remediation"`
}

// Asset is metadata about one discovered resource. QuantumSafe is nil when the
// resource has no algorithm to classify.
type Asset struct {
	Type        string            `json:"type"`
	ID          string            `json:"id"`
	Name        string            `json:"name,omitempty"`
	Region      string            `json:"region,omitempty"`
	Algorithm   string            `json:"algorithm,omitempty"`
	QuantumSafe *bool             `json:"quantum_safe,omitempty"`
	Attributes  map[string]string `json:"attributes,omitempty"`
}

// Check records whether one service could be read in one region.
type Check struct {
	Service string `json:"service"`
	Region  string `json:"region,omitempty"`
	Status  string `json:"status"`
	Message string `json:"message,omitempty"`
}

// Summary holds the counts shown in the console and the CLI.
type Summary struct {
	Assets            int `json:"assets"`
	Findings          int `json:"findings"`
	High              int `json:"high"`
	Medium            int `json:"medium"`
	Low               int `json:"low"`
	QuantumVulnerable int `json:"quantum_vulnerable_assets"`
	ChecksFailed      int `json:"checks_failed"`
}

// Report is the result of one scan.
type Report struct {
	Provider    string    `json:"provider"`
	Account     string    `json:"account"`
	Status      string    `json:"status"`
	Regions     []string  `json:"regions,omitempty"`
	StartedAt   time.Time `json:"started_at"`
	CompletedAt time.Time `json:"completed_at"`
	Summary     Summary   `json:"summary"`
	Findings    []Finding `json:"findings"`
	Assets      []Asset   `json:"assets"`
	Checks      []Check   `json:"checks"`
}

// collector gathers results from concurrent service scans.
type collector struct {
	mu     sync.Mutex
	report Report
	seen   map[string]bool
}

func newCollector(provider, account string) *collector {
	return &collector{
		seen: map[string]bool{},
		report: Report{
			Provider: provider, Account: account, StartedAt: time.Now().UTC(),
			Findings: []Finding{}, Assets: []Asset{}, Checks: []Check{},
		},
	}
}

func (c *collector) asset(a Asset) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.report.Assets = append(c.report.Assets, a)
}

// finding adds f once per rule, resource and region.
func (c *collector) finding(f Finding) {
	f.Provider = c.report.Provider
	sum := sha256.Sum256([]byte(strings.Join([]string{f.Provider, c.report.Account, f.RuleID, f.Region, f.Resource}, "\x00")))
	f.ID = hex.EncodeToString(sum[:8])
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.seen[f.ID] {
		return
	}
	c.seen[f.ID] = true
	c.report.Findings = append(c.report.Findings, f)
}

func (c *collector) check(ch Check) {
	if r := []rune(ch.Message); len(r) > 300 {
		ch.Message = string(r[:300]) + "…"
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	c.report.Checks = append(c.report.Checks, ch)
}

func severityRank(s string) int {
	switch s {
	case SeverityHigh:
		return 0
	case SeverityMedium:
		return 1
	default:
		return 2
	}
}

// finish sorts everything so repeated scans of an unchanged account produce the
// same findings in the same order.
func (c *collector) finish() *Report {
	c.mu.Lock()
	defer c.mu.Unlock()
	r := c.report
	sort.Slice(r.Findings, func(i, j int) bool {
		a, b := r.Findings[i], r.Findings[j]
		if ra, rb := severityRank(a.Severity), severityRank(b.Severity); ra != rb {
			return ra < rb
		}
		return a.RuleID+a.Region+a.Resource < b.RuleID+b.Region+b.Resource
	})
	sort.Slice(r.Assets, func(i, j int) bool {
		a, b := r.Assets[i], r.Assets[j]
		return a.Type+a.Region+a.ID < b.Type+b.Region+b.ID
	})
	sort.Slice(r.Checks, func(i, j int) bool {
		a, b := r.Checks[i], r.Checks[j]
		return a.Service+a.Region+a.Message < b.Service+b.Region+b.Message
	})
	r.Status = StatusComplete
	r.Summary = Summary{Assets: len(r.Assets), Findings: len(r.Findings)}
	for _, f := range r.Findings {
		switch f.Severity {
		case SeverityHigh:
			r.Summary.High++
		case SeverityMedium:
			r.Summary.Medium++
		default:
			r.Summary.Low++
		}
	}
	for _, a := range r.Assets {
		if a.QuantumSafe != nil && !*a.QuantumSafe {
			r.Summary.QuantumVulnerable++
		}
	}
	for _, ch := range r.Checks {
		if ch.Status == CheckDenied || ch.Status == CheckError {
			r.Summary.ChecksFailed++
			r.Status = StatusPartial
		}
	}
	r.CompletedAt = time.Now().UTC()
	return &r
}

// quantumSafe classifies an AWS key or certificate algorithm. It
// returns nil when the algorithm is not recognized.
func quantumSafe(algorithm string) *bool {
	a := strings.ToUpper(strings.ReplaceAll(algorithm, "-", "_"))
	yes, no := true, false
	for _, m := range []string{"ML_DSA", "ML_KEM", "SLH_DSA", "XWING"} {
		if strings.Contains(a, m) {
			return &yes
		}
	}
	for _, m := range []string{"RSA", "ECC", "EC_", "ECDSA", "SM2", "P256"} {
		if strings.Contains(a, m) {
			return &no
		}
	}
	for _, m := range []string{"SYMMETRIC", "HMAC", "AES"} {
		if strings.Contains(a, m) {
			return &yes
		}
	}
	return nil
}

// sensitivePorts are the administration and database ports that should never be
// reachable from the whole internet.
var sensitivePorts = []struct {
	port int64
	name string
}{
	{22, "SSH"}, {3389, "RDP"}, {1433, "SQL Server"}, {3306, "MySQL"},
	{5432, "PostgreSQL"}, {6379, "Redis"}, {27017, "MongoDB"},
}

// exposedServices names the sensitive services inside an inclusive port range.
func exposedServices(from, to int64) []string {
	var out []string
	for _, p := range sensitivePorts {
		if from <= p.port && p.port <= to {
			out = append(out, fmt.Sprintf("%s (%d)", p.name, p.port))
		}
	}
	return out
}

// runAll runs the jobs with bounded concurrency and waits for all of them.
func runAll(jobs []func()) {
	sem := make(chan struct{}, maxConcurrency)
	var wg sync.WaitGroup
	for _, job := range jobs {
		wg.Add(1)
		sem <- struct{}{}
		go func() {
			defer wg.Done()
			defer func() { <-sem }()
			job()
		}()
	}
	wg.Wait()
}

// Readable reports whether at least one service was read successfully.
func (r *Report) Readable() bool {
	for _, ch := range r.Checks {
		if ch.Status == CheckOK {
			return true
		}
	}
	return false
}
