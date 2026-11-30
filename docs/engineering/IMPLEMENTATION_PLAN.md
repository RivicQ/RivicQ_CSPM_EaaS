# Implementation Plan

Plan date: 2026-11-30. Branch: `feature/rivicq-platform-modernization`. No direct push to `main`, no PR merge, no production deploy, no billing activation, no secret rotation, and no destructive DB operation are authorized.

## Phase 0 — Freeze and audit

Status: complete.

- Pin baseline commit `41f8d90b7f47d75a5b55788b44ae813fee474d40`.
- Record remote, PR backlog, dirty paths, and branch state.
- Run backend, frontend, security, quality, and product audits.
- Produce the required audit docs and architecture diagram.

Acceptance: audit docs exist and claims are traceable to source or tool output.

## Phase 1 — P0 authentication and tenant isolation

Status: complete in working tree.

- Add tenant predicates to all flagged ID-only handlers.
- Require JWT tenant context for tenant-data writes.
- Return 404 when a tenant-scoped row is absent or foreign.
- Add source-level regression enforcement.

Acceptance: `go test ./...` passes and tenant-scoped query test passes.

## Phase 2 — Schema alignment

Status: complete in working tree.

- Add additive Enterprise columns with `IF NOT EXISTS`.
- Backfill compliance-control tenant IDs.
- Avoid destructive migrations and production DB operations.
- Add schema regression test.

Acceptance: `go test ./internal/database/...` passes.

## Phase 3 — UX and policy parity

Status: complete in working tree.

- Share the password policy between registration UI and backend behavior.
- Clamp the strength meter.
- Keep login compatible with existing credentials.
- Add boundary tests.

Acceptance: web type-check, lint, and targeted Jest suites pass.

## Phase 4 — Dependency and CI posture

Status: complete in working tree.

- Upgrade OpenTelemetry modules to `v1.47.0`.
- Verify `govulncheck` has no affecting vulnerabilities.
- Keep the govulncheck CI gate in place.

Acceptance: `govulncheck ./...` reports no affecting vulnerabilities.

## Phase 5 — Delivery hygiene

Status: complete in working tree.

- Stage previously untracked components, docs, and tests required by tracked imports and Pages verification.
- Preserve explicit static route entries for direct SPA links.
- Keep the Pages deployment as a static labeled demo only.

Acceptance: required files are present in the index and Pages verifier passes.

## Phase 6 — Remaining hardening

Status: pending / blocked by scope or external configuration.

- Triage remaining high-severity findings from the prior architecture/security review.
- Extract selected PR work from #76 and #71 only after rebase and review.
- Triage `gitleaks` and `npm audit` findings.
- Add behavioral multi-tenant integration tests against a real database.
- Configure live provider integrations only with authorized credentials.
- Complete responsive browser review at all requested widths.
- Validate production/Enterprise deployment in an authorized environment.

## Sequencing rule

Do not merge, deploy, or claim production readiness until Phase 6 items that affect tenant isolation, secret handling, CI enforcement, and external configuration have explicit owners, evidence, and sign-off.
