# Phase 1 — Repository Audit

- **Repository:** `https://github.com/RivicQ/RivicQ_CSPM_EaaS`
- **Audit date:** 2026-12-29
- **Branch audited:** `feat/cspm-1-0-integrations` (base `release/pilot-readiness-2026-12` @ `48d6329`; `origin/main` @ `3765b43`)
- **Method:** source inspection, route/migration grep, existing test suites, build commands, and reproducible local runs. Every row below points to files or commands; no claim relies on README/marketing copy.

Status vocabulary: `IMPLEMENTED`, `TESTED`, `CONFIGURED`, `VERIFIED`, `BLOCKED`, `PLANNED`.

## 1. Stack discovered

| Layer | Technology | Evidence |
|---|---|---|
| Backend | Go 1.26.11 (`go 1.26.0`), Gin v1.9.1, logrus, lib/pq | `go.mod`, `internal/server/server.go`, `internal/api/*` |
| Frontend | React 18.2, TypeScript (strict), MUI 5.15, React Query 5.90, CRA 5 (`react-scripts`) | `web/package.json`, `web/tsconfig.json`, `web/src/App.tsx` |
| Database | PostgreSQL; append-only checksum-guarded migrations | `internal/database/migrations.go`, `internal/database/migrate.go`, `internal/database/enterprise_database.go` |
| AuthN/AuthZ | JWT sessions, bcrypt, TOTP MFA, workspace invites, RBAC, signed license gate | `internal/authn/*`, `internal/auth/*`, `internal/api/enterprise/license.go` |
| CLI | `rivicq` static scanner/policy gate; (`bin/rivicq`) | `cmd/rivicq`, `internal/intelligence`, `internal/discovery` |
| Other binaries | `eaas`, `server`, `scanner`, `demo-scanner`, `tools` | `cmd/*` |
| CI/CD | 28 GitHub Actions workflows; GitHub Pages + Cloudflare Pages + Helm/K8s/Terraform deploy assets | `.github/workflows/*`, `deploy/*` |
| Quantum | Go taxonomy/provider packages + optional Python Qiskit companion | `internal/quantum/*`, `sdk/python/rivicq_qiskit` |

## 2. Architecture

```mermaid
flowchart LR
  subgraph Clients
    WEB[React SPA<br/>web/]
    CLI[rivicq CLI<br/>cmd/rivicq]
    EaaS[EaaS binary<br/>cmd/eaas]
  end
  subgraph API[Go Gin server - cmd/server]
    OSS[OSS API<br/>internal/api/oss]
    ENT[Enterprise API<br/>internal/api/enterprise]
    SHR[Shared handlers<br/>internal/api/shared]
    MW[Auth / License / Tenant middleware]
  end
  subgraph Core[Core engines]
    DISC[Discovery/scanners<br/>cryptoscan, discovery, intelligence]
    QP[Quantum/PQC<br/>qiskitprofile, nistpqc, provider]
    CONN[Connector framework<br/>connectors, vanta, ibmconnectors]
    LEG[Legacy cloud SDKs<br/>awscloud, azurecloud, gcpcloud, ibmcloud]
    COMP[Compliance/controls<br/>compliance, controls, bom]
  end
  PG[(PostgreSQL)]
  VANTA[Vanta Build Integrations API]
  IBM[IBM Key Protect / QRadar]
  WEB --> API
  CLI --> DISC
  EaaS --> EaaSStore[(JSON sandbox store)]
  OSS --> SHR --> Core
  ENT --> SHR
  ENT --> CONN
  CONN --> VANTA
  CONN --> IBM
  ENT --> LEG
  API --> PG
  API --> DISC
  DISC --> QP
```

## 3. Backend component map

| Component | Responsibility | Key files | Tested? |
|---|---|---|---|
| HTTP server | Edition detection, `/healthz`, `/readyz`, `/edition`, `/api/v1` mount, OpenAPI stub | `internal/server/server.go` | Yes (`internal/server`) |
| OSS API | CBOM, assets, scans, dashboard, Kubernetes, monitoring, Cilium, ecosystem | `internal/api/oss/handlers.go` | Yes (`tests`, `internal/api/shared`) |
| Enterprise API | Inventory, compliance, multicloud, CNCF, Terraform, quantum, audit, API keys, webhooks, integrations, AI analysis | `internal/api/enterprise/*.go` (20 handlers + 3 test files) | Yes (unit + DB integration tag) |
| Shared handlers/auth | CBOM, assets, GitHub scanning/webhooks, OAuth, auth, BOM, firmware/identity, intelligence | `internal/api/shared/*.go` | Yes (multiple test files) |
| AuthN | Passwords, bootstrap rotation, sessions, MFA, invites | `internal/authn` | Yes |
| AuthZ/RBAC | Role permissions and route permission map | `internal/auth` | Yes |
| Licensing | Signed HMAC license validation; enterprise fail-closed | `internal/api/enterprise/license.go`, `internal/edition` | Yes |
| Connector framework | Catalog, AES-256-GCM sealed credentials, rate-limited retrying HTTP client | `internal/connectors` | Yes |
| Vanta client | OAuth client_credentials/code/refresh/suspend, scoped PUT resources, finding mapping | `internal/vanta` | Yes |
| IBM adapters | Key Protect IAM + key metadata, QRadar offenses | `internal/ibmconnectors` | Yes |
| Legacy cloud SDKs | AWS/Azure/GCP/IBM Cloud inventory | `internal/{aws,azure,gcp,ibm}cloud` | **No tests** |
| Scanner engine | Static SAST, secrets, SCA, SBOM/CBOM, IaC, container, policy gate | `internal/cryptoscan`, `internal/discovery`, `internal/intelligence` | Yes (`internal/intelligence`, CLI, corpus tests) |
| Quantum/PQC | Local Shor/Grover/NIST taxonomy, provider registry, IBM Quantum opt-in, attestation | `internal/quantum/*` | Yes (Go tests; Python tests) |
| Data layer | Core + enterprise migrations, DB wrappers | `internal/database` | Indirect (integration tests with Postgres) |
| EaaS sandbox | Separate beta service, JSON file store | `cmd/eaas`, `internal/eaas` | Yes (`internal/eaas`) |
| Platform | Billing/leads/IBM/notifications | `internal/platform` | Yes (`platform_test.go`) |
| Observability | Metrics/tracing hooks | `internal/observability` | **No tests** |

## 4. Frontend component map

- Shell: `web/src/App.tsx` (59 route entries, lazy-loaded pages, `RequireEnterprise`/`RequireRole` guards), `web/src/layouts/Layout.tsx` (sidebar nav + icon map), `web/src/ops/navigation.ts`.
- Public/site pages: Home, Pricing, Product, CSPM/CBOM/PQC/Security/Enterprise public, IBM Partner, Request demo, Contact, Docs/Maps.
- Console pages (`web/src/pages/`): Dashboard, Assets, Findings, Scanner, CSPM, Analytics, Settings, Admin, Tools, InfraDiscovery, BOM, Pipeline, API/AI Security, HSM, Governance, Migration, CRM.
- Enterprise pages (`web/src/pages/enterprise/`): Inventory, Integrations, Compliance, Quantum, MultiCloud, CNCF, Terraform, IBMCloud, AWSCloud, QuantumAttestation, CloudPosture, ConformancePacks, CSPM, PlatformModules/SecurityModule.
- Data access: single Axios service map `web/src/services/api.ts` (`integrationService`, `cloudService`, `cncfService`, `terraformService`, `postureService`, `complianceService`, …).
- Auth context: `web/src/context/AuthContext.tsx` (role, edition, `backendReachable`, demo mode), `web/src/auth/roles.ts`.
- Baseline checks: `npm --prefix web run type-check` and `npm --prefix web run build` pass on 2026-12-29.

## 5. Database entity relationship (principal tables)

```mermaid
erDiagram
  tenants ||--o{ users : has
  tenants ||--o{ scan_jobs : owns
  tenants ||--o{ repositories : owns
  tenants ||--o{ cloud_accounts : owns
  tenants ||--o{ integration_connectors : owns
  tenants ||--o{ audit_events : records
  tenants ||--o{ compliance_frameworks : configures
  integration_connectors ||--o{ integration_sync_runs : produces
  compliance_frameworks ||--o{ compliance_controls : contains
  scan_jobs ||--o{ findings : yields
  scan_jobs ||--o{ cbom_reports : yields
  users ||--o{ auth_sessions : authenticates
  tenants ||--o{ api_keys : issues
  tenants ||--o{ webhooks : registers
  webhooks ||--o{ webhook_deliveries : delivers
```

Tables observed in migrations (`internal/database/migrations.go`, `internal/database/enterprise_database.go`, `deploy/migrations`): `ai_assets, api_keys, assets, audit_events, auth_sessions, auth_tokens, bom_reports, cbom_reports, cloud_accounts, cloud_connections, cncf_tools, commercial_leads, compliance_controls, compliance_frameworks, compliance_reports, crypto_assets, cryptographic_assets, eaas_* (8 tables), enterprise_audit_events, findings, hardware_assets, hsm_keys, infrastructure_assets, integration_connectors, integration_sync_runs, inventory_assets, kubernetes_clusters, quantum_attestations, quantum_scans, repositories, risk_assessments, scan_jobs, schema_migrations, security_events, software_assets, sso_configs, tenants, terraform_assets, users, webhook_deliveries, webhooks`.

Migration rules: `internal/database/migrations.go` is append-only with checksum guard (`migrate.go`); enterprise migrations are idempotent and run at startup; `audit_events` base columns are extended with `actor_role/resource_type/resource_id/result` in core migrations.

## 6. API inventory (287 route registrations in `internal/api`)

| Domain | Prefix (representative) | Registrations | Source |
|---|---|---:|---|
| Enterprise core | `/cbom, /assets, /security, /dashboard, /cloud, /sso, /analytics, /kubernetes, /monitoring, /cspm, /enterprise/{ibm,aws,gcp,quantum}, /scans` | 66 | `internal/api/enterprise/handlers.go` |
| Compliance | `/compliance/*` (frameworks, controls, dashboards, scan, risks) | 21 | `internal/api/enterprise/compliance.go` |
| Inventory | `/inventory/*` | 19 | `internal/api/enterprise/inventory.go` |
| Multi-cloud | `/cloud/accounts*`, `/cloud/resources*` | 15 | `internal/api/enterprise/multicloud.go` |
| CNCF | `/cncf/*` (tools, health, dashboard, integrations) | 15 | `internal/api/enterprise/cncf.go` |
| Terraform | `/terraform/*` | 13 | `internal/api/enterprise/terraform.go` |
| Quantum attestation | `/quantum/*` | 12 | `internal/api/enterprise/quantum_attestation.go` |
| Integrations | `/integrations/*` (catalog, summary, connectors CRUD/test/sync/runs/oauth) | 11 | `internal/api/enterprise/integrations.go` |
| Webhooks | `/webhooks/*` | 6 | `internal/api/enterprise/webhooks.go` |
| API keys / audit / AI | `/api-keys`, `/audit`, `/ai` | 10 | `internal/api/enterprise/{apikeys,audit,ai_analysis}.go` |
| OSS edition | `/cbom, /assets, /scans, /security, /dashboard, /kubernetes, /monitoring, /cilium, /ecosystem, /core` | 47 | `internal/api/oss/handlers.go` |
| Shared/auth | `/auth/*, /github/*, /firmware/*, /identity/*, /bom/*, intelligence, demo dashboard, artifact analysis` | 52 | `internal/api/shared/*.go` |

Public health endpoints: `GET /healthz`, `GET /readyz`, `GET /edition`, `GET /openapi.json` (`internal/server/server.go:189`). Enterprise routes are mounted after auth then `LicenseMiddleware` then `RequireTenantContext` (`internal/api/enterprise/handlers.go:30-43`).

## 7. Evidence-based gap register

| Area | Existing implementation | Evidence | Gap | Risk | Priority | Action |
|---|---|---|---|---|---|---|
| Authentication | JWT sessions, bcrypt, TOTP, forced bootstrap rotation, invites, session disable | `internal/authn/*` + tests; `tests/integration/postgres_test.go`; `internal/server/server.go` `/healthz` `/readyz` | No transactional email for invites; no SSO ACS handshake (config store only) | Medium | P2 | Keep manual invite relay documented; SSO remains operator task |
| Tenancy | JWT tenant claim is source of truth; `X-Tenant-ID` ignored; enterprise auth-before-license; source-level tenant-write audit | `internal/tenant/context.go`; `tests/integration/enterprise_boundary_test.go`; `internal/api/enterprise/tenant_audit_test.go`; `integrations_integration_test.go` cross-tenant 404 | Legacy cloud SDK handlers rely on shared guards, not dedicated cross-tenant DB tests per endpoint | Medium | P1 | Extend per-handler cross-tenant integration tests as endpoints are touched |
| Connectors | Shared framework with catalog, AES-256-GCM sealing, AAD per tenant/connector, rate-limited retry HTTP, sync runs with payload-hash idempotency, audit events; UI hub at `/enterprise/integrations` | `internal/connectors/*` (+tests); `internal/api/enterprise/integrations.go`; `integrations_test.go`; `Integrations.tsx` | No key-rotation endpoint yet (key ID/version not stored per ciphertext); sync runs are synchronous in-request; circuit breaker absent | Medium | P1/P2 | Add key versioning/rotation command + async job queue when required |
| Vanta | Build Integrations client: client_credentials + authorization_code exchange, refresh rotation persisted, suspend on delete, scoped resource PUT with hash idempotency, unsupported/private-only `custom_resource` handling | `internal/vanta/{client,resources}.go` + tests; `integrations.go` routes; `integrations_integration_test.go` | No live Vanta partner/customer verification; live rate-limit behavior only simulated | High (for live claim) | P0 to unblock live | `BLOCKED` on Vanta partner approval/customer credentials; document mapping gaps |
| IBM | Key Protect v2 key metadata (no key material) with IAM token; QRadar offenses read; validation + sync normalized rows | `internal/ibmconnectors/{keyprotect,qradar,options}.go` + tests; `integrations.go` | No live IBM Cloud/QRadar account runs; no pagination beyond documented limit; offense sync is read-only | Medium | P1 | `BLOCKED` on credentials; add pagination cursors if API requires |
| Database | Append-only core migrations with checksum guard; enterprise tables `integration_connectors`/`integration_sync_runs` keyed to tenants; optional separate enterprise DB; `cloud_accounts` aligned via idempotent `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`; CNCF queries match `last_health_check_at` | `internal/database/{migrations,migrate,enterprise_database}.go`; `internal/api/enterprise/multicloud_cncf_integration_test.go`; integration tests create/drop rows in scratch DB `rivicq_integrations_test` | Enterprise table DDL runs idempotently at startup rather than through core checksum ledger; no backup/restore test; fresh-DB migration equivalence only tested for the touched tables | Medium | P1 | Schema drift on `cloud_accounts`/`cncf_tools` fixed and tested; keep adding migration-ledger coverage as tables change |
| Frontend | React SPA with guarded enterprise routes, Integrations hub, honest empty/error states on MultiCloud/CNCF/Terraform/ConformancePacks | `web/src/App.tsx`; `web/src/pages/enterprise/{Integrations,MultiCloud,CNCF,Terraform,ConformancePacks}.tsx`; type-check/build/eslint pass | Other enterprise pages (e.g., IBMCloud/AWSCloud/CloudPosture/Quantum) still need fabrication audit; no browser E2E suite in repo | Medium | P1 | Audit remaining pages for static fallbacks; add Playwright/cypress E2E in later phase |
| Benchmarks | Self-authored scanner corpus (`internal/api/shared/scanner_corpus_test.go`) and synthetic dataset generator (`internal/benchmarks/datasets.go`); baseline microbenchmarks (`tests/benchmark-baseline.json`) | `RIVICQ_SCANNER_ACCURACY.md` explicitly labels corpus self-authored; `internal/benchmarks/datasets.go` uses `math/rand` "realistic" data | No reproducible external open-source benchmark; synthetic generator naming overstates realism | High (credibility) | P0 | Added pinned OSS harness `benchmarks/corpora.json` + `scripts/run_oss_benchmark.py`; results in `docs/engineering/BENCHMARK_RESULTS.md` |
| Quantum/Qiskit | Go local PQC taxonomy (`qiskitprofile`, `nistpqc`, `oqsengine`, provider registry, IBM Quantum opt-in), Python companion with taxonomy + Bell demo | `internal/quantum/*` tests; `sdk/python/rivicq_qiskit/*`; quantum API routes in `handlers.go:238-242` | Python deps unpinned; only one Aer demo; no agility plan/CBOM validation CLI; no checked benchmark record | Medium | P1 | Pinned `qiskit==2.6.3`, `qiskit-aer==0.18.4`; added Aer experiments, agility planner, CBOM validator, benchmark record (`docs/engineering/QUANTUM_QISKIT_WORKSTREAM.md`) |
| Background jobs | Scan manager and queue helpers | `internal/discovery/scan_manager.go`; rate-limiter ticker in `internal/middleware/ratelimit.go` | Connector sync is request-bound; no durable worker/cron for scheduled syncs | Medium | P1 | `PLANNED`; document manual/synchronous sync |
| Observability | logrus structured logs; metrics middleware/hooks | `internal/observability` (no test files); `internal/middleware` tests | No tracing/metrics integration tests; connector audit events go to DB not log pipeline | Low/Medium | P2 | Add tests and dashboards later |
| CI/CD & deploy | 28 workflows; Pages verification script; Helm/K8s/Terraform manifests | `.github/workflows/*`; `scripts/verify-pages-build.sh`; `deploy/*` | Workflow config is not proof of hosted run; Helm chart completeness varies; live deploy needs secrets/license | Medium | P1 | Do not claim production readiness from local build alone |
| Docs/status | Honest status docs, feature matrix, capabilities manifest | `docs/IMPLEMENTATION_STATUS.md`, `docs/CAPABILITIES.yaml`, `docs/KNOWN_LIMITATIONS.md`, `docs/audit/FEATURE_MATRIX.md` | Some older root reports repeat stale/synthetic framing | Low | P2 | Keep manifest + engineering docs aligned per pass |

## 8. Security gap register

| Gap | Evidence | Severity | Status / mitigation |
|---|---|---|---|
| Integration credentials require encryption key; creation returns 503 without it | `internal/connectors/secrets.go` (`ErrEncryptionKeyUnavailable`); `integrations_integration_test.go` | High if misconfigured | Fail closed; operator must set `RIVICQ_INTEGRATION_ENCRYPTION_KEY` (32-byte base64) |
| Secrets redaction in logs/API | `connectorView` omits ciphertext; unit test asserts view has no ciphertext; audit events omit secret values | High | Tested in `integrations_test.go` + integration tests |
| Legacy cloud SDK packages (`awscloud`, `azurecloud`, `gcpcloud`, `ibmcloud`) have no tests | `go test` output: `[no test files]` for each; files in `internal/*cloud` | Medium | Treat as connector-dependent; add contract tests before claiming verified |
| No key rotation mechanism for sealed connector credentials | `internal/connectors/secrets.go` single env key; `CredentialAAD` uses tenant+connector | Medium | Documented limitation; key rotation `PLANNED` |
| SSO/SAML handshake absent | `docs/KNOWN_LIMITATIONS.md`; config handlers only in `handlers.go` `/sso` | Medium | Not implemented by design; do not claim SSO complete |
| Historical secrets remain in git history | `docs/IMPLEMENTATION_STATUS.md` current-tree secret scan row | Medium | Current-tree gitleaks gate; no history rewrite planned |
| `internal/benchmarks` synthetic generator named "RealWorldDataset" | `internal/benchmarks/datasets.go` | Low (credibility) | New OSS benchmark harness reports provenance; old generator left untouched for compatibility |

## 9. Integration readiness matrix

| Provider | Code | Unit tests | DB/API integration tests | Live authenticated run | Status |
|---|---|---|---|---|---|
| Vanta (private client credentials) | `internal/vanta/client.go`, `resources.go`; `integrations.go` | Yes (`internal/vanta`) | Yes (`TestIntegrationVantaPrivateLifecycleAndTenantIsolation`) | Not run — credentials/partner approval absent | `IMPLEMENTED`, `TESTED`, live `BLOCKED` |
| Vanta (public authorization code + refresh) | Same + OAuth exchange route | Yes | Yes (`TestIntegrationVantaPublicOAuthAndRefreshRotation`) | Not run — Vanta admin consent absent | `IMPLEMENTED`, `TESTED`, live `BLOCKED` |
| IBM Key Protect | `internal/ibmconnectors/keyprotect.go` | Yes | Metadata sync via handler logic (unit) | Not run | `IMPLEMENTED`, `TESTED` (mock), live `BLOCKED` |
| IBM QRadar | `internal/ibmconnectors/qradar.go` | Yes | Normalization via unit | Not run | `IMPLEMENTED`, `TESTED` (mock), live `BLOCKED` |
| AWS / Azure / GCP / IBM Cloud SDKs | `internal/*cloud` | No | No | Not run | `IMPLEMENTED` (code), unverified, `BLOCKED` |
| Convex/Stripe/Better Auth scaffolds | `integrations/*` | N/A | N/A | N/A | `NOT_IMPLEMENTED` (inert) |

## 10. Test coverage baseline (commands run 2026-12-29)

| Command | Result |
|---|---|
| `go build ./...` | Pass |
| `go test ./...` | Pass (46 internal packages + `tests`, `tests/unit`; `internal/intelligence` ~45s, `internal/server` ~5s) |
| `go test ./internal/api/enterprise/ ./internal/connectors/ ./internal/vanta/ ./internal/ibmconnectors/ -count=1` | Pass |
| `RIVICQ_TEST_DATABASE_URL=... go test -tags integration ./internal/api/enterprise/ -run TestIntegration -count=1` | Pass (17.4s; scratch Postgres DB; includes new Multi-Cloud + CNCF schema/tenant-isolation tests) |
| `npm --prefix web run type-check` | Pass |
| `npm --prefix web run build` | Pass |
| ESLint on `Integrations, MultiCloud, CNCF, Terraform, ConformancePacks` | 0 problems |
| Quantum: `PYTHONPATH=sdk/python .venv/bin/python -m unittest discover -s sdk/python -p 'test_*.py'` | 17 tests pass (Aer enabled); without Qiskit, 13 pass + 4 skipped |
| OSS benchmark: `python3 scripts/run_oss_benchmark.py --repeat 3` | Pass; 4 pinned corpora; results in `docs/engineering/BENCHMARK_RESULTS.md` |
| Quantum benchmark: `make quantum-benchmark` | Pass; results in `docs/engineering/quantum-benchmark.json` |

Coverage gaps: no repo-wide statement of Go coverage percentage; legacy cloud SDKs, `internal/observability`, `internal/operator`, `internal/cilium` have no tests; no browser E2E suite.

## 11. Existing production blockers

1. **External credentials absent:** Vanta partner/customer account, IBM Cloud API key, QRadar console token, AWS/Azure/GCP accounts. Integration smoke against live providers is `BLOCKED`.
2. **Required secrets not provisioned:** `RIVICQ_INTEGRATION_ENCRYPTION_KEY`, license signing key/license, `GITHUB_TOKEN`, database DSNs, OAuth app credentials.
3. **Hosting:** GitHub Pages is a static SPA without production API; hosted API/database requires separate deployment.
4. **Email/SSO:** invite email delivery and IdP SSO handshake are not implemented.
5. **Operational maturity:** no connector key-rotation endpoint, no durable scheduled sync worker, Helm chart completeness varies, and observability lacks tests.
6. **Accuracy claims:** scanner corpus is self-authored; OSS benchmark measures throughput/inventory, not ground-truth precision/recall.

## 12. Remediation landed during this pass (for traceability)

- Integration connector hub (`internal/connectors`, `internal/vanta`, `internal/ibmconnectors`, `internal/api/enterprise/integrations.go`, `web/src/pages/enterprise/Integrations.tsx`) with unit + Postgres integration tests.
- Honest enterprise UI states replacing fabricated fallbacks in Multi-Cloud, CNCF, Terraform IaC and Conformance Packs.
- Reproducible OSS benchmark harness and recorded results (`benchmarks/*`, `scripts/run_oss_benchmark.py`, `docs/engineering/BENCHMARK_RESULTS.md`).
- Quantum workstream hardening: pinned Qiskit/Aer, Aer experiments (Bell, Bernstein–Vazirani, Grover), crypto-agility planner, CBOM validator, benchmark record, setup script (`sdk/python`, `scripts/quantum-setup.sh`, `scripts/quantum_benchmark.py`).
