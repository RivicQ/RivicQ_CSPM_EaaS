# Implementation status

Evidence-based snapshot refreshed on the current integration branch during the 2026-12-07 pilot-hardening pass, the 2026-12-29 engineering audit/benchmark/quantum pass, and the 2026-12-31 website/console QA release pass. The Pages pilot gate and composite build verification were added on 2026-11-14. The EaaS rows reflect the standalone build merged into `main` in `2720da2`. EaaS is a separate product surface: it does not change any CSPM result, pilot claim, or score. Classification:

> Current status: PARTIALLY IMPLEMENTED — controlled pilot ready for static cryptographic inventory; production Enterprise remains BLOCKED BY EXTERNAL CONFIGURATION. Next: validate the buyer, trigger, and authorized source tree with named security leaders, then ship the workflow, console, scanner, evidence, security, accessibility, and release-readiness roadmap.

- `VERIFIED` — implementation exists, workflow works, tests ran in the recorded pass
- `LIMITED` — works inside a stated local/sandbox boundary; not production-capable
- `PARTIALLY_IMPLEMENTED` — code exists; coverage, connectors, or honesty bounds remain
- `NOT_IMPLEMENTED` — do not claim it
- `BLOCKED` — needs credentials, a running Postgres, or an operator task
- `Experimental` / `Integration pending` — labels used by the EaaS API and portal where integration or validation is absent

Companion: [PRODUCT_STATUS.md](PRODUCT_STATUS.md), [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md), [ARCHITECTURE.md](ARCHITECTURE.md), [audit/FEATURE_MATRIX.md](audit/FEATURE_MATRIX.md). EaaS companions: [EAAS_PRODUCT_STATUS.md](EAAS_PRODUCT_STATUS.md), [EAAS_API.md](EAAS_API.md), [EAAS_DEPLOYMENT.md](EAAS_DEPLOYMENT.md), [EAAS_SECURITY_PRIVACY.md](EAAS_SECURITY_PRIVACY.md), [EAAS_LIMITATIONS.md](EAAS_LIMITATIONS.md), [EAAS_TESTING_CI.md](EAAS_TESTING_CI.md), [EAAS_FREEMIUM_AND_METERING.md](EAAS_FREEMIUM_AND_METERING.md).

All rows in the table below are CSPM only; EaaS starts in the section after it.

| Feature | Class | Evidence | Next |
|---|---|---|---|
| CLI `rivicq scan` / CBOM+SBOM / policy gate | VERIFIED | `cmd/rivicq`, `internal/intelligence`; `go test ./internal/intelligence ./cmd/rivicq` | Keep golden datasets in CI |
| Invalid `--fail-on` / `--format` as usage (exit 2) | VERIFIED | `ParseFailOn`, `ParseOutputFormat`; was silent BLOCK fallback | — |
| RSA-2048 classified, not auto-BLOCK | VERIFIED | `TestEvaluatePolicyAllowsRSA2048WithoutBlock` | — |
| CycloneDX CBOM export | VERIFIED | `internal/intelligence/cyclonedx.go` + tests | — |
| Tenant isolation on scan report | VERIFIED | `tests/scan_tenant_isolation_test.go` | SQL-layer tests still thin |
| JWT tenant_id; `X-Tenant-ID` ignored | VERIFIED | `internal/tenant/context.go` | — |
| Bootstrap identity requires explicit non-default credentials | VERIFIED | `internal/authn/password.go`, `internal/api/shared/standard_auth.go`; `TestSeedBootstrapRejectsPublishedDefault`, `TestValidateBootstrapIdentity` | Test runtime is the only exemption |
| Forced bootstrap password rotation | VERIFIED | `internal/authn/enforce.go`, `internal/authn/rotation_enforce_test.go`; `tests/integration/postgres_test.go` | Persist `must_change_password` across restarts and SQL stores |
| Workspace invite, accept, role change, and disable | VERIFIED (LIMITED delivery) | `internal/authn/service.go`, `internal/authn/handlers.go`, `internal/authn/invite_test.go`; `web/src/pages/Admin.tsx`, `web/src/pages/AcceptInvite.tsx` | No transactional email or tenant-creation endpoint; tokens are relayed manually |
| Enterprise auth before license | VERIFIED | `internal/api/enterprise/handlers.go`; `tests/integration/enterprise_boundary_test.go` | Keep `401` before `403` and cross-tenant `404` |
| Current-tree secret scan | VERIFIED | `.gitleaks.toml`; `security-scan` in `.github/workflows/ci-cd.yml` | Historical commits still contain findings; do not rewrite history |
| Scheduled security workflows | PARTIALLY_IMPLEMENTED | CodeQL 120-minute cap; DAST preflights its target and fails on ZAP failures; Snyk no longer swallows findings. 2026-12-31: `.github/workflows/snyk-security.yml` applies `--severity-threshold=high` to blocking tests and makes monitor steps warning-only; local `govulncheck`, `npm audit`, and `golangci-lint` pass; `gosec` reports 75 existing findings | Workflow edits are not hosted-run evidence until the next authenticated run passes; triage gosec findings |
| CORS allow-list; localhost off in production env | VERIFIED | `internal/middleware/cors.go` + tests | Set `CORS_ORIGINS` per deploy |
| Production refuse start without DB | VERIFIED | `internal/server/server.go` unless `RIVICQ_ALLOW_DEMO_MODE=1` | — |
| Firmware / identity **static** analysis | PARTIALLY_IMPLEMENTED | CLI + API; no execution, no Infineon MCU, no private-key extract | Documented as static-only |
| GitHub Pages public scan | BLOCKED | Static SPA; no production API | Deploy API or use CLI |
| Pages pilot gate + capability manifest | VERIFIED | `docs/PILOT_READINESS.md`, `docs/PILOT_ONBOARDING.md`, `docs/CAPABILITIES.yaml`, `/pilot/` | Keep the manifest aligned with every phase |
| Composite Pages build verification | VERIFIED | `scripts/build-pages.sh` calls `scripts/verify-pages-build.sh`; both Pages workflows run it. Current build passes **210 checks** with 73 routes from `scripts/spa-routes.txt` | Treat a failed verification as a failed deploy |
| Static SPA deep links | VERIFIED (LIMITED: dynamic ids) | `scripts/spa-routes.txt` emits direct entries for 73 public/auth, console/enterprise, and known module routes; browser sweeps confirm 51/52 app routes return 200 and the dynamic asset probe keeps the documented 404 fallback | Add new finite routes to the manifest; arbitrary `/assets/:id` and unknown module ids still use `404.html` |
| Static demo console/no-network mode | VERIFIED (LIMITED: labeled demo data) | `Layout.tsx`, `useWorkspaceContext.ts`, and affected pages gate live queries on `backendReachable && !isDemo`; Playwright 34-route demo sweep reports 0 console/page/request errors and 0 bad API responses; CBOM demo scan adapter remains local | Keep demo data labelled; do not enable live queries without a reachable backend |
| Production edition probing | VERIFIED | `web/src/config/editions.ts` skips localhost port probing outside local development; `web/src/config/editions.test.ts` passes | Keep probes local-only |
| Cloud connectors | BLOCKED | Need customer credentials | Empty state when missing; see Integration connector hub |
| Integration connector hub (Vanta, IBM Key Protect, IBM QRadar) | TESTED (live external APIs BLOCKED) | `internal/connectors`, `internal/vanta`, `internal/ibmconnectors`, `internal/api/enterprise/integrations.go`, `web/src/pages/enterprise/Integrations.tsx`; unit tests + `-tags integration` Postgres tests pass | Set `RIVICQ_INTEGRATION_ENCRYPTION_KEY`; live provider runs need customer credentials and Vanta admin consent |
| Enterprise UI honest data states (Multi-Cloud, CNCF, Terraform, Conformance Packs) | VERIFIED | `web/src/pages/enterprise/{MultiCloud,CNCF,Terraform,ConformancePacks,Integrations}.tsx`; `npm --prefix web run type-check` and build pass | Remaining enterprise pages still need a fabrication audit |
| Repository audit + gap register | VERIFIED | `docs/engineering/PHASE_1_REPOSITORY_AUDIT.md` (architecture, ER, API inventory, security/integration gaps, test baseline) | Keep aligned each pass |
| Open-source scanner benchmark | TESTED (LIMITED: throughput/inventory only) | `benchmarks/corpora.json`, `scripts/run_oss_benchmark.py`, `docs/engineering/BENCHMARK_RESULTS.md`; 4 SHA-256-pinned corpora, 3 runs each | Not an accuracy claim; live scan run is local |
| Quantum/Qiskit research companion | TESTED (LIMITED: local Aer simulation) | `sdk/python/rivicq_qiskit/{experiments,agility}.py` + tests; `scripts/quantum-setup.sh`; `docs/engineering/quantum-benchmark.json`; pinned `qiskit==2.6.3`, `qiskit-aer==0.18.4` | IBM Quantum hardware execution BLOCKED on credentials; production scoring remains Go |
| SSO ACS handshake | NOT_IMPLEMENTED | Config store only | Operator IdP task |
| Live Infineon MCU / HSM key inspection | NOT_IMPLEMENTED | Out of scope | Interface docs only |
| Integrations Convex/Stripe/Better Auth | NOT_IMPLEMENTED | Scaffolds in `integrations/` | Do not wire as live |

## EaaS (standalone; separate from CSPM)

Evidence scope: `cmd/eaas/main.go`, `internal/eaas/`, `web/eaas/index.html`, `deploy/migrations/004_eaas_schema.sql`, `.github/workflows/eaas-ci.yml`, `go.mod`.

| Feature | Class | Evidence | Next |
|---|---|---|---|
| Standalone binary/API on `:9091`; `/healthz`, `/api/eaas/v1/*`, `/api/beta/v1/*` | VERIFIED | `cmd/eaas/main.go`, `internal/eaas/http.go` | Keep independent of the CSPM router |
| Portal at `/` and `/portal`, served by the binary (not GitHub Pages) | VERIFIED | `cmd/eaas/main.go:34-37`, `web/eaas/index.html` | No Pages deployment is implied |
| Account/session lifecycle (bcrypt, verification code, bearer sessions) | VERIFIED | `internal/eaas/service.go:107-292`, `internal/eaas/eaas_test.go:109-321` | Email delivery Integration pending |
| Projects, hashed API keys shown once, rotate/revoke, tenant isolation | VERIFIED | `internal/eaas/service.go:330-500`, `internal/eaas/eaas_test.go:323-348` | Keep cross-tenant access at 404 |
| Classical crypto (AES-256-GCM, HMAC-SHA-256, SHA-256, `crypto/rand`) | VERIFIED | `internal/eaas/crypto.go`, `internal/eaas/eaas_test.go:455-477` | Labelled Beta implemented; no CAVP/FIPS claim |
| ML-KEM-768 / ML-DSA-65 via `github.com/cloudflare/circl` v1.6.1 | Experimental | `internal/eaas/crypto.go`, `go.mod`, `internal/eaas/eaas_test.go:109-321` | SLH-DSA NOT_IMPLEMENTED |
| Server-held key lifecycle; private bytes never returned | LIMITED | `internal/eaas/service.go`, `internal/eaas/store.go:79-89` | Private bytes are base64 in the sandbox state file; no HSM custody |
| Free = 10,000 operations/month, 60 RPM; numeric quota/RPM enforcement | VERIFIED | `internal/eaas/plans.go`, `internal/eaas/service.go:604-677`, `internal/eaas/eaas_test.go:350-392` | Keep metering metadata-only |
| Plan switch changes entitlements only | PARTIALLY_IMPLEMENTED | `internal/eaas/service.go:844-859`, `docs/EAAS_FREEMIUM_AND_METERING.md` | Stripe/payment collection NOT_IMPLEMENTED |
| Beta registration `received_pending_review`, admin review gated by `EAAS_ADMIN_TOKEN` | VERIFIED; LIMITED (manual review) | `internal/eaas/service.go:880-943`, `internal/eaas/http.go:62-66`, `internal/eaas/eaas_test.go:394-433` | No email delivery or automated approval |
| Strict CORS allowlist; security headers | VERIFIED | `internal/eaas/http.go:70-102`, `internal/eaas/eaas_test.go:478-492` | Configure `EAAS_ALLOWED_ORIGINS` per deploy |
| Metadata-only usage events | VERIFIED | `internal/eaas/store.go:91-105`, `internal/eaas/service.go:754-829` | Do not add payloads or secrets |
| Seven EaaS package tests and full repository suite passed locally | VERIFIED | `internal/eaas/eaas_test.go`, `docs/EAAS_TESTING_CI.md` | Full repository `go test ./...` passed after EaaS addition |
| CI: gofmt, vet, build, full `go test ./...` | PARTIALLY_IMPLEMENTED | `.github/workflows/eaas-ci.yml` | CI config is not local full-suite evidence; no deploy gate |
| Production Postgres repository / migration runner | BLOCKED | `deploy/migrations/004_eaas_schema.sql` is a target schema only | Needs a repository, host, and applied migration |
| Hosted EaaS, payments/payment webhooks, email delivery | NOT_IMPLEMENTED | No host, mailer, or payment adapter in `internal/eaas/` | Integration pending; do not claim |
| CAVP/FIPS validation, AI operations, quantum hardware, HSM custody, wireless operations | NOT_IMPLEMENTED | No implementation in `internal/eaas/`; `web/eaas/index.html` | Do not claim |

Qiskit scores are a **local taxonomy**, not IBM Quantum jobs, and are a CSPM score only. EaaS is excluded from CSPM scores, pilot readiness, and production-readiness verdicts.
