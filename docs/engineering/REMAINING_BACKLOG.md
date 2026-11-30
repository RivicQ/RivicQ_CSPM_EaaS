# Remaining Backlog

Backlog date: 2026-11-30. Items are ordered by risk and should not be closed without evidence.

## P0 before any production claim

1. Run behavioral multi-tenant integration tests against a real PostgreSQL database for every tenant-scoped handler. Source-level enforcement is not a substitute.
2. Apply additive Enterprise migrations to a staging database that already contains core-created `cloud_accounts` and `quantum_attestations` rows; verify columns and backfill.
3. Triage the remaining high-severity findings from `docs/OSS_TO_ENTERPRISE_ARCHITECTURE_SECURITY_REVIEW.md`, especially EaaS self-upgrade/verification bypass, production-demo warn-only behavior, sandbox key custody, CI gate strictness, Docker build-context secrets, Helm/deploy defects, SaaS Helm defaults, and historical SSH keys.
4. Decide and document the production password-rotation policy for existing users with pre-policy credentials.
5. Triage all redacted `gitleaks` matches and rotate only with explicit authorization.

## P1 before hosted EaaS or billing

1. Resolve `npm audit` findings: 58 total, including 3 critical and 32 high.
2. Confirm that every CI gate fails closed on production-impacting findings rather than warning only.
3. Configure and verify email delivery, OAuth, Stripe/checkout, hosted DB/RLS, and audit log retention.
4. Validate scanner integrations with real configured sources; keep unavailable states until then.
5. Extract selected work from PR #76 (evidence metadata, deterministic CycloneDX, CLI validation, partner fixtures) after rebase.
6. Review PR #71 security fixes for relevance to current `main`; do not merge the PR wholesale.

## P1 product and UX

1. Complete responsive review at 1920x1080, 1600x900, 1440x900, 1366x768, tablet, and mobile widths and attach captures.
2. Record the outcome of the five security-leader interviews target dated 2026-11-24; the date has passed and the item must not be reported as on-time.
3. Validate public copy with interview findings; preserve certification, demo, and customer-asset honesty constraints.
4. Replace manually mirrored TypeScript password policy with a generated shared artifact if drift is observed.

## P2 hygiene

1. Review `gosec` findings individually and suppress only documented false positives.
2. Reduce React/act and React Router future-flag warnings in tests.
3. Keep PR backlog under review; close or rebase stale Dependabot PRs after dependency verification.
4. Add a clean-checkout CI job that proves tracked files build without relying on untracked working-tree files.
5. Improve migration tests to assert constraints and indexes, not only column presence.

## Explicitly out of scope in this work

- Direct push to `main`.
- PR merge without permission.
- Production or Enterprise deployment.
- Billing activation.
- Secret rotation.
- Destructive database operations.
- Customer data ingestion or substitution into demos.
