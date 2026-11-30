# Security Audit

Audit date: 2026-11-30. Baseline commit: `41f8d90b7f47d75a5b55788b44ae813fee474d40`. Branch: `feature/rivicq-platform-modernization`.

## Threat model

- Actor: authenticated tenant user or API-key holder who knows a resource UUID.
- Asset: security events, cloud accounts, CNCF tools, quantum attestations, Terraform resources, compliance controls, audit metadata.
- Primary risk: ID-only access bypassing tenant boundaries on a multi-tenant server.
- Secondary risk: schema drift causing runtime failure or silently unavailable Enterprise capability.
- Tertiary risk: client-side policy accepting credentials the server rejects, producing misleading UX and avoidable failed requests.

## Verified controls

- `internal/api/enterprise/tenancy.go:46-53` rejects authenticated requests without tenant context.
- `internal/api/enterprise/tenancy.go:57-69` fails closed for mutating handlers.
- Core migrations include tenant indexes for security events and audit events.
- Demo mode is explicitly labeled in server startup and public copy; it is not presented as production data.
- Enterprise integrations report `unavailable` / `unconfigured` when real provider credentials are absent.
- GitHub Pages static demo is isolated from production and does not activate billing or backend writes.

## P0 findings and remediation

### Cross-tenant IDOR surface

| Handler | Baseline | Current remediation |
| --- | --- | --- |
| `ResolveSecurityEvent` | `WHERE id = $1` | Adds `tenant_id = $2` with `requestTenant(c)` |
| `UpdateCloudAccount` | `WHERE id = $5` | Adds tenant predicate, JWT tenant gate, and 404 on no rows |
| `DeleteCloudAccount` | `WHERE id = $1` | Adds tenant predicate, JWT tenant gate, and 404 on no rows |
| `UpdateTool` | `WHERE id = $4` | Adds tenant predicate, JWT tenant gate, and 404 on no rows |
| `DeleteTool` | `WHERE id = $1` | Adds tenant predicate, JWT tenant gate, and 404 on no rows |
| `GetAttestation` | `WHERE id = $1` | Adds `jwtTenantOrAbort(c)` and tenant predicate |
| `GetTerraformResource` | `WHERE id = $1` | Adds `jwtTenantOrAbort(c)` and tenant predicate |
| `ListControls` | Framework ownership only | Adds `compliance_controls.tenant_id` predicate |

Regression enforcement is in `internal/api/enterprise/tenant_scoped_queries_test.go`.

### Shared-DB schema drift

Additive, non-destructive `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` statements were added for Enterprise columns in `internal/database/enterprise_database.go`. No destructive migration, column rewrite, or production database operation was performed. Regression enforcement is in `internal/database/enterprise_schema_test.go`.

### Password policy parity

`web/src/utils/passwordPolicy.ts` mirrors the backend policy: at least 12 characters, at most 72 bytes, no leading/trailing whitespace, no common-password exact match, at least three character classes, and no email-local-part or organization derivation. Tests cover valid, short, common, weak-class, whitespace, byte-ceiling, email, and organization cases.

## Dependency and scanner posture

- OpenTelemetry modules were upgraded from `v1.45.0` to `v1.47.0`.
- `govulncheck ./...` now reports no affecting vulnerabilities; two imported-package and one module-level advisory remain non-reaching.
- `gosec -quiet ./...` reports 80 findings, mostly fixtures and false positives. The `internal/eaas/crypto.go:138` nonce warning is a false positive; the nonce is generated with `crypto/rand` at lines 131-134.
- `gitleaks detect --no-git --redact --no-banner --exit-code 0` found 759 redacted matches in fixtures/docs/history-sized content; individual triage remains pending.
- `npm audit --omit=dev --audit-level=high` reports 58 findings (9 low, 14 moderate, 32 high, 3 critical).

## Residual risks

- Production database state was not inspected; additive migrations must be applied by an operator before deployment.
- No live tenant separation test was run against a real multi-tenant database.
- Historical secret findings are redacted but not fully triaged; production secret rotation is not authorized in this work.
- EaaS self-upgrade/verification bypass, warn-only production-demo behavior, sandbox key custody, CI gate strictness, Docker build-context secret handling, Helm/deploy defects, over-privileged SaaS defaults, and historical SSH key findings from the prior architecture/security audit are not all closed by this branch.
- External provider integrations remain unconfigured and must stay unavailable in product copy.

## Security sign-off

Security posture is improved but not production-ready. Static demo and controlled pilot inventory remain supportable; production Enterprise and hosted EaaS remain blocked by external configuration and the residual high-severity findings listed above.
