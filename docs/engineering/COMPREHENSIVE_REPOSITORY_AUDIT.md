# Comprehensive Repository Audit

Audit date: 2026-11-30. Repository: `git@github.com:RivicQ/RivicQ_CSPM_EaaS.git`. Baseline commit: `41f8d90b7f47d75a5b55788b44ae813fee474d40`. Working branch: `feature/rivicq-platform-modernization`.

## Scope

- Backend: Go Gin server, OSS/Enterprise edition routers, tenant middleware, database migrations, authn, scanner adapters, EaaS, and CLI entrypoints.
- Frontend: React console, public shell, auth flow, theme system, static marketing/demo Pages artifacts.
- Delivery: GitHub Actions, GitHub Pages verifier, Helm charts, Dockerfiles, dependency posture, PR backlog.
- Product: alignment between claimed capability, verified implementation, and operator-facing copy.

## Method

- Read entrypoints, route registration, migrations, middleware, and handlers; followed call sites to persistence and external adapters.
- Queried GitHub PR metadata through the API; 23 PRs were open at audit time.
- Ran `go build ./...`, `go test ./...`, `go vet ./...`, `gofmt -l .`, `govulncheck ./...`, web type-check, lint, and Jest suites.
- Ran `golangci-lint`, `gosec`, `gitleaks`, `npm audit`, and `helm lint`.
- Inspected the working-tree diff and staged previously untracked component files needed by tracked imports.

## Verified topology

- `internal/server/server.go:86-98` creates an optional DB, installs middleware, and runs core migrations before serving.
- `internal/api/enterprise/handlers.go:40-56` uses a separate Enterprise DB when configured; otherwise it aligns Enterprise tables onto the core DB.
- `internal/api/enterprise/handlers.go:95-98` mounts multicloud, CNCF, Terraform, and related Enterprise route groups.
- `internal/authn/password.go:12-14` and `:44-79` define the authoritative password policy.
- `internal/api/enterprise/tenancy.go:41-69` defines tenant resolution and fail-closed mutating context.
- The architecture diagram is at `../../.archify/architecture-rivicq-platform-modernization-20261130-135518/rivicq-platform-modernization.html`.

## Findings by severity

### P0 — tenant isolation

The following handlers used client-supplied IDs without a tenant predicate at baseline:

| Area | Source | Risk |
| --- | --- | --- |
| Security event resolve | `internal/api/shared/handlers.go:451` | Cross-tenant state change |
| Cloud account update/delete | `internal/api/enterprise/multicloud.go:219`, `:242` | Cross-tenant write/delete |
| CNCF tool update/delete | `internal/api/enterprise/cncf.go:178`, `:201` | Cross-tenant write/delete |
| Quantum attestation read | `internal/api/enterprise/quantum_attestation.go:199` | Cross-tenant data disclosure |
| Terraform resource read | `internal/api/enterprise/terraform.go:196` | Cross-tenant data disclosure |
| Compliance control list | `internal/api/enterprise/compliance.go:319-331` | Defense-in-depth gap |

Remediation in this branch adds tenant predicates, fail-closed JWT tenant checks for writes, and `RowsAffected` checks for update/delete. `internal/api/enterprise/tenant_scoped_queries_test.go` enforces these predicates in source.

### P0 — schema mismatch on shared core DB

Core migrations create `cloud_accounts` and `quantum_attestations` before Enterprise setup. Enterprise `CREATE TABLE IF NOT EXISTS` statements are skipped, so Enterprise-specific columns were absent. Missing columns included `cloud_accounts.regions`, `services`, `credentials_encrypted`, `last_scan_at`, and `quantum_attestations.asset_id`, `quantum_provider`, `qubit_count`, `error_rate`, `attestation_data`, `expires_at`.

Remediation adds additive `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` statements in `internal/database/enterprise_database.go` plus a compliance-control tenant backfill. `internal/database/enterprise_schema_test.go` enforces the statements.

### P0 — frontend/backend password policy mismatch

`web/src/pages/AuthPage.tsx` accepted eight-character passwords and could render a 133% strength meter, while `internal/authn/password.go` requires 12–72 bytes and three of four character classes. Remediation introduces `web/src/utils/passwordPolicy.ts`, applies it only to registration, keeps login accepting existing credentials, clamps the meter to 100%, and adds boundary tests.

### P0 — clean-checkout build gap

Tracked files imported `web/src/components/ThemeToggle.tsx` and `web/src/components/brand/CompanyFooter.tsx` while those files were untracked. Both are now staged in the working tree along with the required untracked docs and tests.

### P1 — dependency vulnerability

`govulncheck ./...` found reachable `GO-2026-6975` and `GO-2026-6974` through OpenTelemetry `v1.45.0`. Modules were upgraded to `v1.47.0`; the current scan reports zero affecting vulnerabilities.

### P1 — PR hygiene

- PR #85: open, clean, 0 behind/2 ahead, 74 files, candidate base for current branch.
- PR #76: draft, dirty, 49 behind/5 ahead; extract selective evidence/scanner work only.
- PR #71: open, dirty, 100 behind/5 ahead; do not merge; selectively reapply security fixes if still relevant.

### P1 — product/status honesty

External integrations remain unconfigured. They must continue to report unavailable/unconfigured rather than live or verified. The static Pages demo is explicitly labeled and is not a production deployment.

## Tool results

- `go build ./...`, `go test ./...`, `go vet ./...`, `gofmt -l .`: pass.
- `govulncheck ./...`: no affecting vulnerabilities after upgrade.
- `golangci-lint run --timeout 5m ./...`: 0 issues.
- `gosec -quiet ./...`: 80 findings; many fixtures/false positives; nonce finding at `internal/eaas/crypto.go:138` is a false positive because the nonce is generated with `crypto/rand`.
- `gitleaks detect --no-git --redact --no-banner --exit-code 0`: 759 redacted matches in 263.36 MB; not individually triaged.
- `npm audit --omit=dev --audit-level=high`: 58 findings, including 3 critical and 32 high.
- `helm lint deploy/helm/cryptobom-oss deploy/helm/cryptobom-enterprise deploy/helm/cryptobom-saas`: 3 charts linted, 0 failed; Enterprise warns on missing required secret values.

## Limitations

- No live database, cloud provider, quantum provider, billing provider, or email provider was configured for validation.
- Production and Enterprise deployments were not performed.
- Browser screenshots at the requested 1920x1080, 1600x900, 1440x900, 1366x768, tablet, and mobile widths are unavailable in this environment.
- `gh` is not installed and no GitHub token is available; PR submission cannot be completed locally.
- Uncommitted changes are not proof against pinned `HEAD`; the architecture diagram cites only committed bytes.
