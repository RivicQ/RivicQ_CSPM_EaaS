# Dependency Security

Date: 2026-11-30  
Branch: `security/rivicq-19-point-hardening`

## Runtime/toolchain

- Go module: `github.com/rivic-q/cryptobom-saas`
- Go directive: `1.26.0`
- Local toolchain used for validation: `go1.26.11` darwin/arm64
- Backend framework: Gin `v1.9.1`
- Database driver: `github.com/lib/pq`
- Frontend: React/TypeScript under `web/`
- Observability: OpenTelemetry modules upgraded to `v1.47.0` in the prior hardening commit.

## Current evidence

| Scanner | Scope | Latest recorded result | Disposition |
| --- | --- | --- | --- |
| `govulncheck ./...` | Go reachable vulnerabilities | No affecting vulnerabilities; non-reaching advisories noted previously | Re-run before release |
| `gosec -quiet ./...` | Go security rules | 80 findings, mostly fixtures/false positives | Triage open |
| `gitleaks detect --no-git --redact` | Secrets in tree/history-sized content | 759 redacted matches | Triage and rotation open |
| `npm audit --omit=dev --audit-level=high` | Production npm dependencies | 58 findings: 9 low, 14 moderate, 32 high, 3 critical | Open — release blocker |

The npm and gosec counts are baseline findings from the prior audit. They must be refreshed after dependency or code changes; do not assume the numbers are unchanged.

## Policy

1. Lockfiles are committed (`go.sum`, `web/package-lock.json`).
2. Production dependencies must not contain unresolved critical advisories without a documented, owner-approved exception.
3. New dependencies require a short justification: maintained, necessary, license-compatible, and not duplicating an existing library.
4. Security tooling runs in CI, but a green build is not a substitute for triage.
5. Secrets must never be placed in dependency configuration, CI logs, or source.
6. Container images and GitHub Actions must be pinned to reviewed versions or digests for production releases.

## Remediation workflow

```bash
# Go
go list -m -u all
govulncheck ./...
go get <module>@<fixed-version>
go mod tidy
go test ./...

# Frontend
cd web
npm audit --omit=dev
npm audit fix
npm run typecheck
npm run lint
CI=true npm test -- --watchAll=false
npm run build
```

Rules:

- Prefer direct dependency upgrades over broad `npm audit fix --force`.
- Review transitive changes and lockfile diffs.
- Re-run the full test suite after each dependency batch.
- If an advisory is accepted temporarily, record the advisory ID, affected path, compensating control, owner, and expiry.

## Supply-chain controls to add before production

- Generate and store an SBOM for each release.
- Sign release artifacts and images.
- Enforce least-privilege, short-lived CI credentials.
- Pin third-party GitHub Actions by commit SHA where practical.
- Enable branch protection and required security checks.
- Review dependency licenses for distribution obligations.

## Known dependency blockers

- The 32 high and 3 critical npm findings block a production Enterprise claim.
- Historical secret findings block a clean supply-chain statement until triaged and rotated.
- Go vulnerability status must be re-established on the release commit, not inherited from an earlier commit.
