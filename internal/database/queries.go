package database

import (
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
)

// Query interface for database operations
type Queries struct {
	db *sql.DB
}

// ErrNotFound is returned when a tenant-scoped lookup matches no row. Callers
// must map it to 404 rather than 500 so a cross-tenant probe is
// indistinguishable from a missing resource.
var ErrNotFound = errors.New("not found")

// ErrForbidden is returned when a row exists but belongs to another tenant.
// Handlers should normally translate this to 404 as well.
var ErrForbidden = errors.New("forbidden")

// mapRowError normalises driver errors into the sentinels above.
func mapRowError(err error, tenantID string) error {
	if err == nil {
		return nil
	}
	if errors.Is(err, sql.ErrNoRows) {
		// Distinguish "absent" from "owned by someone else" only where we can
		// cheaply; otherwise both collapse to NotFound for the client.
		return ErrNotFound
	}
	return err
}

// CBOM Report data structures
type CBOMReport struct {
	ID           string    `json:"id" db:"id"`
	TenantID     string    `json:"tenant_id" db:"tenant_id"`
	Name         string    `json:"name" db:"name"`
	Version      string    `json:"version" db:"version"`
	CycloneDXBOM string    `json:"cyclonedx_bom" db:"cyclonedx_bom"`
	Metadata     string    `json:"metadata" db:"metadata"`
	Status       string    `json:"status" db:"status"`
	CreatedAt    time.Time `json:"created_at" db:"created_at"`
	UpdatedAt    time.Time `json:"updated_at" db:"updated_at"`
}

// CryptoAsset data structures
type CryptoAsset struct {
	ID                 string    `json:"id" db:"id"`
	TenantID           string    `json:"tenant_id" db:"tenant_id"`
	CBOMReportID       string    `json:"cbom_report_id" db:"cbom_report_id"`
	Algorithm          string    `json:"algorithm" db:"algorithm"`
	KeySize            int       `json:"key_size" db:"key_size"`
	Usage              string    `json:"usage" db:"usage"`
	Location           string    `json:"location" db:"location"`
	VulnerabilityScore int       `json:"vulnerability_score" db:"vulnerability_score"`
	QuantumSafe        bool      `json:"quantum_safe" db:"quantum_safe"`
	Metadata           string    `json:"metadata" db:"metadata"`
	CreatedAt          time.Time `json:"created_at" db:"created_at"`
	UpdatedAt          time.Time `json:"updated_at" db:"updated_at"`
}

// QuantumAttestation data structures
type QuantumAttestation struct {
	ID              string     `json:"id" db:"id"`
	TenantID        string     `json:"tenant_id" db:"tenant_id"`
	CBOMReportID    string     `json:"cbom_report_id" db:"cbom_report_id"`
	AttestationType string     `json:"attestation_type" db:"attestation_type"`
	QuantumNetwork  string     `json:"quantum_network" db:"quantum_network"`
	Status          string     `json:"status" db:"status"`
	Result          string     `json:"result" db:"result"`
	AttestedAt      *time.Time `json:"attested_at" db:"attested_at"`
	CreatedAt       time.Time  `json:"created_at" db:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at" db:"updated_at"`
}

// SecurityEvent data structures
type SecurityEvent struct {
	ID          string    `json:"id" db:"id"`
	TenantID    string    `json:"tenant_id" db:"tenant_id"`
	EventType   string    `json:"event_type" db:"event_type"`
	Severity    string    `json:"severity" db:"severity"`
	Source      string    `json:"source" db:"source"`
	Description string    `json:"description" db:"description"`
	Metadata    string    `json:"metadata" db:"metadata"`
	Resolved    bool      `json:"resolved" db:"resolved"`
	CreatedAt   time.Time `json:"created_at" db:"created_at"`
	UpdatedAt   time.Time `json:"updated_at" db:"updated_at"`
}

// KubernetesCluster data structures
type KubernetesCluster struct {
	ID        string    `json:"id" db:"id"`
	TenantID  string    `json:"tenant_id" db:"tenant_id"`
	Name      string    `json:"name" db:"name"`
	Endpoint  string    `json:"endpoint" db:"endpoint"`
	Version   string    `json:"version" db:"version"`
	Platform  string    `json:"platform" db:"platform"`
	Region    string    `json:"region" db:"region"`
	Status    string    `json:"status" db:"status"`
	Metadata  string    `json:"metadata" db:"metadata"`
	CreatedAt time.Time `json:"created_at" db:"created_at"`
	UpdatedAt time.Time `json:"updated_at" db:"updated_at"`
}

// NewQueries creates a new Queries instance
func NewQueries(db *sql.DB) *Queries {
	return &Queries{db: db}
}

// CBOM Report operations
func (q *Queries) CreateCBOMReport(report *CBOMReport) error {
	query := `
		INSERT INTO cbom_reports (id, tenant_id, name, version, cyclonedx_bom, metadata, status)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		RETURNING id, created_at, updated_at`

	return q.db.QueryRow(
		query,
		uuid.New().String(),
		report.TenantID,
		report.Name,
		report.Version,
		report.CycloneDXBOM,
		report.Metadata,
		report.Status,
	).Scan(&report.ID, &report.CreatedAt, &report.UpdatedAt)
}

// GetCBOMReport fetches a report scoped to the caller's tenant.
//
// The tenant predicate is not optional: an unknown tenant returns
// ErrNotFound, so a report ID alone never grants access.
func (q *Queries) GetCBOMReport(tenantID, id string) (*CBOMReport, error) {
	query := `
		SELECT id, tenant_id, name, version, cyclonedx_bom,
		       COALESCE(metadata, '{}'::jsonb), COALESCE(status, ''),
		       created_at, updated_at
		FROM cbom_reports
		WHERE id = $1 AND tenant_id = $2`

	report := &CBOMReport{}
	err := q.db.QueryRow(query, id, tenantID).Scan(
		&report.ID, &report.TenantID, &report.Name, &report.Version,
		&report.CycloneDXBOM, &report.Metadata, &report.Status,
		&report.CreatedAt, &report.UpdatedAt,
	)
	if err != nil {
		return nil, mapRowError(err, tenantID)
	}
	return report, nil
}

func (q *Queries) ListCBOMReports(tenantID string, limit, offset int) ([]CBOMReport, error) {
	query := `
		SELECT id, tenant_id, name, version, cyclonedx_bom,
		       COALESCE(metadata, '{}'::jsonb), COALESCE(status, ''),
		       created_at, updated_at
		FROM cbom_reports 
		WHERE tenant_id = $1 
		ORDER BY created_at DESC 
		LIMIT $2 OFFSET $3`

	rows, err := q.db.Query(query, tenantID, limit, offset)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()

	var reports []CBOMReport
	for rows.Next() {
		report := CBOMReport{}
		err := rows.Scan(
			&report.ID, &report.TenantID, &report.Name, &report.Version,
			&report.CycloneDXBOM, &report.Metadata, &report.Status,
			&report.CreatedAt, &report.UpdatedAt,
		)
		if err != nil {
			return nil, err
		}
		reports = append(reports, report)
	}

	return reports, nil
}

// UpdateCBOMReport updates a report only within the caller's tenant.
func (q *Queries) UpdateCBOMReport(tenantID string, report *CBOMReport) error {
	query := `
		UPDATE cbom_reports
		SET name = $3, version = $4, cyclonedx_bom = $5, metadata = $6, status = $7, updated_at = NOW()
		WHERE id = $2 AND tenant_id = $1`

	res, err := q.db.Exec(
		query,
		tenantID, report.ID, report.Name, report.Version,
		report.CycloneDXBOM, report.Metadata, report.Status,
	)
	if err != nil {
		return err
	}
	return requireOneRow(res, "cbom_reports", report.ID)
}

// DeleteCBOMReport deletes a report only within the caller's tenant.
func (q *Queries) DeleteCBOMReport(tenantID, id string) error {
	res, err := q.db.Exec(`DELETE FROM cbom_reports WHERE id = $1 AND tenant_id = $2`, id, tenantID)
	if err != nil {
		return err
	}
	return requireOneRow(res, "cbom_reports", id)
}

// requireOneRow converts "matched nothing" into ErrNotFound so tenant-scoped
// writes cannot silently succeed as no-ops.
func requireOneRow(res sql.Result, table, id string) error {
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return fmt.Errorf("%s %s: %w", table, id, ErrNotFound)
	}
	return nil
}

// Crypto Asset operations
func (q *Queries) CreateCryptoAsset(asset *CryptoAsset) error {
	query := `
		INSERT INTO crypto_assets (id, tenant_id, cbom_report_id, algorithm, key_size, usage, location, vulnerability_score, quantum_safe, metadata)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
		RETURNING id, created_at, updated_at`

	if asset.TenantID == "" {
		return errors.New("crypto asset requires tenant_id")
	}

	return q.db.QueryRow(
		query,
		uuid.New().String(),
		asset.TenantID,
		asset.CBOMReportID,
		asset.Algorithm,
		asset.KeySize,
		asset.Usage,
		asset.Location,
		asset.VulnerabilityScore,
		asset.QuantumSafe,
		asset.Metadata,
	).Scan(&asset.ID, &asset.CreatedAt, &asset.UpdatedAt)
}

// GetCryptoAsset fetches a crypto asset scoped to the caller's tenant.
func (q *Queries) GetCryptoAsset(tenantID, id string) (*CryptoAsset, error) {
	query := `
		SELECT id, tenant_id, cbom_report_id, algorithm,
		       COALESCE(key_size, 0), usage, COALESCE(location, ''),
		       COALESCE(vulnerability_score, 0), COALESCE(quantum_safe, false),
		       COALESCE(metadata, '{}'::jsonb), created_at, updated_at
		FROM crypto_assets
		WHERE id = $1 AND tenant_id = $2`

	asset := &CryptoAsset{}
	err := q.db.QueryRow(query, id, tenantID).Scan(
		&asset.ID, &asset.TenantID, &asset.CBOMReportID, &asset.Algorithm, &asset.KeySize,
		&asset.Usage, &asset.Location, &asset.VulnerabilityScore,
		&asset.QuantumSafe, &asset.Metadata,
		&asset.CreatedAt, &asset.UpdatedAt,
	)
	if err != nil {
		return nil, mapRowError(err, tenantID)
	}
	return asset, nil
}

// ListCryptoAssets lists assets for one report within the caller's tenant.
func (q *Queries) ListCryptoAssets(tenantID, cbomReportID string, limit, offset int) ([]CryptoAsset, error) {
	query := `
		SELECT id, tenant_id, cbom_report_id, algorithm,
		       COALESCE(key_size, 0), usage, COALESCE(location, ''),
		       COALESCE(vulnerability_score, 0), COALESCE(quantum_safe, false),
		       COALESCE(metadata, '{}'::jsonb), created_at, updated_at
		FROM crypto_assets
		WHERE cbom_report_id = $1 AND tenant_id = $2
		ORDER BY created_at DESC
		LIMIT $3 OFFSET $4`

	rows, err := q.db.Query(query, cbomReportID, tenantID, limit, offset)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()

	var assets []CryptoAsset
	for rows.Next() {
		asset := CryptoAsset{}
		err := rows.Scan(
			&asset.ID, &asset.TenantID, &asset.CBOMReportID, &asset.Algorithm, &asset.KeySize,
			&asset.Usage, &asset.Location, &asset.VulnerabilityScore,
			&asset.QuantumSafe, &asset.Metadata,
			&asset.CreatedAt, &asset.UpdatedAt,
		)
		if err != nil {
			return nil, err
		}
		assets = append(assets, asset)
	}

	return assets, nil
}

// UpdateCryptoAsset updates an asset only within the caller's tenant.
func (q *Queries) UpdateCryptoAsset(tenantID string, asset *CryptoAsset) error {
	query := `
		UPDATE crypto_assets
		SET algorithm = $3, key_size = $4, usage = $5, location = $6, vulnerability_score = $7, quantum_safe = $8, metadata = $9, updated_at = NOW()
		WHERE id = $2 AND tenant_id = $1`

	res, err := q.db.Exec(
		query,
		tenantID, asset.ID, asset.Algorithm, asset.KeySize, asset.Usage,
		asset.Location, asset.VulnerabilityScore, asset.QuantumSafe, asset.Metadata,
	)
	if err != nil {
		return err
	}
	return requireOneRow(res, "crypto_assets", asset.ID)
}

// Quantum Attestation operations
func (q *Queries) CreateQuantumAttestation(attestation *QuantumAttestation) error {
	query := `
		INSERT INTO quantum_attestations (id, tenant_id, cbom_report_id, attestation_type, quantum_network, status, result)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		RETURNING id, created_at, updated_at`

	if attestation.TenantID == "" {
		return errors.New("quantum attestation requires tenant_id")
	}

	return q.db.QueryRow(
		query,
		uuid.New().String(),
		attestation.TenantID,
		attestation.CBOMReportID,
		attestation.AttestationType,
		attestation.QuantumNetwork,
		attestation.Status,
		attestation.Result,
	).Scan(&attestation.ID, &attestation.CreatedAt, &attestation.UpdatedAt)
}

// ListQuantumAttestations lists attestations within the caller's tenant.
func (q *Queries) ListQuantumAttestations(tenantID, cbomReportID string, limit, offset int) ([]QuantumAttestation, error) {
	query := `
		SELECT id, tenant_id, cbom_report_id, attestation_type,
		       COALESCE(quantum_network, ''), status,
		       COALESCE(result, '{}'::jsonb), attested_at, created_at, updated_at
		FROM quantum_attestations
		WHERE cbom_report_id = $1 AND tenant_id = $2
		ORDER BY created_at DESC
		LIMIT $3 OFFSET $4`

	rows, err := q.db.Query(query, cbomReportID, tenantID, limit, offset)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()

	var attestations []QuantumAttestation
	for rows.Next() {
		attestation := QuantumAttestation{}
		err := rows.Scan(
			&attestation.ID, &attestation.TenantID, &attestation.CBOMReportID, &attestation.AttestationType,
			&attestation.QuantumNetwork, &attestation.Status, &attestation.Result,
			&attestation.AttestedAt, &attestation.CreatedAt, &attestation.UpdatedAt,
		)
		if err != nil {
			return nil, err
		}
		attestations = append(attestations, attestation)
	}

	return attestations, nil
}

// Security Event operations
func (q *Queries) CreateSecurityEvent(event *SecurityEvent) error {
	query := `
		INSERT INTO security_events (id, tenant_id, event_type, severity, source, description, metadata, resolved)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		RETURNING id, created_at, updated_at`

	return q.db.QueryRow(
		query,
		uuid.New().String(),
		event.TenantID,
		event.EventType,
		event.Severity,
		event.Source,
		event.Description,
		event.Metadata,
		event.Resolved,
	).Scan(&event.ID, &event.CreatedAt, &event.UpdatedAt)
}

func (q *Queries) ListSecurityEvents(tenantID string, limit, offset int) ([]SecurityEvent, error) {
	query := `
		SELECT id, tenant_id, event_type, severity, source,
		       COALESCE(description, ''), COALESCE(metadata, '{}'::jsonb),
		       COALESCE(resolved, false), created_at, updated_at
		FROM security_events 
		WHERE tenant_id = $1 
		ORDER BY created_at DESC 
		LIMIT $2 OFFSET $3`

	rows, err := q.db.Query(query, tenantID, limit, offset)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()

	var events []SecurityEvent
	for rows.Next() {
		event := SecurityEvent{}
		err := rows.Scan(
			&event.ID, &event.TenantID, &event.EventType, &event.Severity,
			&event.Source, &event.Description, &event.Metadata,
			&event.Resolved, &event.CreatedAt, &event.UpdatedAt,
		)
		if err != nil {
			return nil, err
		}
		events = append(events, event)
	}

	return events, nil
}

// Kubernetes Cluster operations
func (q *Queries) CreateKubernetesCluster(cluster *KubernetesCluster) error {
	query := `
		INSERT INTO kubernetes_clusters (id, tenant_id, name, endpoint, version, platform, region, status, metadata)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
		RETURNING id, created_at, updated_at`

	return q.db.QueryRow(
		query,
		uuid.New().String(),
		cluster.TenantID,
		cluster.Name,
		cluster.Endpoint,
		cluster.Version,
		cluster.Platform,
		cluster.Region,
		cluster.Status,
		cluster.Metadata,
	).Scan(&cluster.ID, &cluster.CreatedAt, &cluster.UpdatedAt)
}

func (q *Queries) ListKubernetesClusters(tenantID string, limit, offset int) ([]KubernetesCluster, error) {
	query := `
		SELECT id, tenant_id, name, endpoint,
		       COALESCE(version, ''), COALESCE(platform, ''), COALESCE(region, ''),
		       COALESCE(status, ''), COALESCE(metadata, '{}'::jsonb),
		       created_at, updated_at
		FROM kubernetes_clusters 
		WHERE tenant_id = $1 
		ORDER BY created_at DESC 
		LIMIT $2 OFFSET $3`

	rows, err := q.db.Query(query, tenantID, limit, offset)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()

	var clusters []KubernetesCluster
	for rows.Next() {
		cluster := KubernetesCluster{}
		err := rows.Scan(
			&cluster.ID, &cluster.TenantID, &cluster.Name, &cluster.Endpoint,
			&cluster.Version, &cluster.Platform, &cluster.Region,
			&cluster.Status, &cluster.Metadata,
			&cluster.CreatedAt, &cluster.UpdatedAt,
		)
		if err != nil {
			return nil, err
		}
		clusters = append(clusters, cluster)
	}

	return clusters, nil
}

// Metrics and analytics operations
func (q *Queries) GetMetricsOverview(tenantID string) (map[string]interface{}, error) {
	var totalAssets, quantumSafeAssets, vulnerabilities float64

	// Get total assets
	err := q.db.QueryRow(`
		SELECT COUNT(*) FROM crypto_assets ca 
		JOIN cbom_reports cr ON ca.cbom_report_id = cr.id 
		WHERE cr.tenant_id = $1
	`, tenantID).Scan(&totalAssets)
	if err != nil {
		return nil, err
	}

	// Get quantum safe assets
	err = q.db.QueryRow(`
		SELECT COUNT(*) FROM crypto_assets ca 
		JOIN cbom_reports cr ON ca.cbom_report_id = cr.id 
		WHERE cr.tenant_id = $1 AND ca.quantum_safe = true
	`, tenantID).Scan(&quantumSafeAssets)
	if err != nil {
		return nil, err
	}

	// Get vulnerabilities count
	err = q.db.QueryRow(`
		SELECT COUNT(*) FROM security_events se 
		WHERE se.tenant_id = $1 AND se.resolved = false
	`, tenantID).Scan(&vulnerabilities)
	if err != nil {
		return nil, err
	}

	// Get algorithm distribution
	rows, err := q.db.Query(`
		SELECT ca.algorithm, COUNT(*) 
		FROM crypto_assets ca 
		JOIN cbom_reports cr ON ca.cbom_report_id = cr.id 
		WHERE cr.tenant_id = $1 
		GROUP BY ca.algorithm
	`, tenantID)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()

	algorithms := make(map[string]int)
	for rows.Next() {
		var algorithm string
		var count int
		if err := rows.Scan(&algorithm, &count); err != nil {
			return nil, err
		}
		algorithms[algorithm] = count
	}

	// No assets means nothing has been measured, so never report a passing score.
	complianceScore := 0.0
	if totalAssets > 0 {
		complianceScore = (quantumSafeAssets / totalAssets) * 100
	}

	return map[string]interface{}{
		"total_assets":     totalAssets,
		"quantum_safe":     quantumSafeAssets,
		"vulnerabilities":  vulnerabilities,
		"compliance_score": complianceScore,
		"algorithms":       algorithms,
	}, nil
}

// Health check
func (q *Queries) HealthCheck() error {
	var dbVersion string
	err := q.db.QueryRow("SELECT version()").Scan(&dbVersion)
	if err != nil {
		return fmt.Errorf("database health check failed: %w", err)
	}
	return nil
}

// InsertAuditEvent logs an audit event to the database
func (q *Queries) InsertAuditEvent(tenantID, eventType, requestID, method, path string, status, latencyMs int, ip, userAgent, actorID string) error {
	_, err := q.db.Exec(
		`INSERT INTO audit_events (tenant_id, event_type, request_id, method, path, status, latency_ms, ip, user_agent, actor_id)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
		tenantID, eventType, requestID, method, path, status, latencyMs, ip, userAgent, actorID,
	)
	return err
}
