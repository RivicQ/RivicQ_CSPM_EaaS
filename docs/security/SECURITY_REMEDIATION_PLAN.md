# Security Remediation Plan

Audit date: 2026-11-30  
Branch: `security/rivicq-19-point-hardening`  
Baseline: `869acba`

The plan uses P0 (block release), P1 (fix before hosted production), P2 (hardening or operational debt). A finding is not closed until code, test evidence, and deployment state agree.

## P0 — release blockers

| ID | Finding | Severity | Status | Remediation | Evidence |
| --- | --- | --- | --- | --- | --- |
| SEC-001 | Payment webhook accepted events without a configured webhook secret when only `STRIPE_SECRET_KEY` was present | Critical | Fixed in branch | `Configured()` now requires the webhook secret; `HandleWebhook` refuses an empty secret and always verifies HMAC | `internal/platform/payments.go`, `platform_test.go::TestPaymentWebhookFailsClosedWithoutWebhookSecret` |
| SEC-002 | Enterprise webhook URLs could target loopback/private/metadata services, follow redirects, or read unbounded responses | High | Fixed in branch | Validate HTTP(S) URL, reject credentials, enforce discovery target policy, deny redirects, bound response reads, validate again at delivery | `internal/api/enterprise/webhooks.go`, `webhooks_hardening_test.go` |
| SEC-003 | Webhook secrets were UUIDs stored in plaintext | High | Fixed in branch | 32-byte `crypto/rand` secret; AES-256-GCM at rest when key is configured; production refuses without a key | `internal/api/enterprise/webhooks.go`, `webhooks_hardening_test.go` |
| SEC-004 | Webhook update/delete returned success when no tenant row matched | High | Fixed in branch | Check `RowsAffected` and return 404 | `internal/api/enterprise/webhooks.go` |
| SEC-005 | `?access_token=` was accepted on every authenticated route, leaking JWTs into URLs/logs | High | Fixed in branch | Query token permitted only for `GET /api/v1/scans/:id/stream`; bearer header is the only other source | `internal/authn/query_token.go`, `query_token_test.go` |
| SEC-006 | API responses used a permissive CSP with `unsafe-inline`/`unsafe-eval` | High | Fixed in branch | API CSP is `default-src 'none'` plus `frame-ancestors`, `base-uri`, `form-action` none; deprecated XSS header set to `0` | `internal/middleware/security.go`, `bodylimit_test.go::TestSecurityHeadersTightenAPIPolicy` |
| SEC-007 | Global request-body limits were absent; payment webhook used unbounded `io.ReadAll` | High | Fixed in branch | 4 MiB default middleware with upload-route exemptions; 1 MiB payment webhook cap | `internal/middleware/bodylimit.go`, `internal/platform/handlers.go`, `bodylimit_test.go` |
| SEC-008 | API-key roles were not validated and API-key requests lacked permission context | High | Fixed in branch | Canonical role validation, bounded scopes, permission binding, short-key rejection, 404 on missing mutations | `internal/api/enterprise/apikeys.go`, `apikeys_hardening_test.go` |
| SEC-009 | GitHub owner/repo/path values were interpolated into API URLs without validation | Medium-High | Fixed in branch | Owner/repo character and length validation; path segments escaped | `internal/api/shared/github_scanning.go`, `github_scanning_test.go` |
| SEC-010 | SAML/LDAP configuration handlers could fall back to the shared default tenant on a write path | High | Fixed in branch | Both handlers use `mutatingTenantIDFor` | `internal/api/enterprise/handlers.go` |
| SEC-011 | Demo identities were only warned about in production | High | Fixed in branch | Startup refuses `DEMO_MODE` in a production runtime | `internal/api/shared/standard_auth.go` |
| SEC-012 | PostgreSQL RLS is not enforced; app connects as table owner and does not set per-request `app.tenant_id` | High | Blocked | Requires a DB access refactor: per-tenant connection/transaction, `SET LOCAL app.tenant_id`, `FORCE ROW LEVEL SECURITY`, policies, and live regression tests. Do not claim RLS before this is complete | `internal/database/*` |
| SEC-013 | Production Enterprise external configuration is incomplete | Critical | Blocked | Configure PostgreSQL TLS, license, OIDC/SSO, payment/email, HSM/quantum providers, CORS, trusted proxies, monitoring, backups, and validated secrets | `docs/security/SECURITY_CONFIGURATION.md` |

## P1 — fix before hosted production

| ID | Finding | Severity | Status | Remediation |
| --- | --- | --- | --- | --- |
| SEC-101 | npm production dependency audit reports 58 findings (9 low, 14 moderate, 32 high, 3 critical) | High | Open | Upgrade affected packages, remove unused dependencies, re-run `npm audit --omit=dev --audit-level=high`, document accepted transitive risks |
| SEC-102 | Historical gitleaks scan found 759 redacted matches | High | Open | Triage every unique match, rotate any real credential at origin, document false positives, never reprint values |
| SEC-103 | gosec reports 80 findings, mostly fixtures/false positives | Medium | Open | Triage by rule; fix real issues; suppress with justification and file references |
| SEC-104 | Rate limiting is process-local | Medium | Open | Move API and login limits to a shared store before multi-replica Enterprise |
| SEC-105 | Audit events have no immutable external sink | Medium | Open | Ship audit events to append-only/WORM storage with retention and alerting |
| SEC-106 | Legacy plaintext webhook secrets remain readable | Medium | Open | Recreate or re-encrypt existing webhook secrets; remove plaintext fallback after migration |
| SEC-107 | No live multi-tenant PostgreSQL isolation test | High | Blocked | Provision a disposable DB and run cross-tenant read/write/IDOR tests against real policies |
| SEC-108 | No verified backup/restore drill | High | Blocked | Run restore into an isolated environment and record RTO/RPO evidence |
| SEC-109 | Browser screenshots at requested widths unavailable | Low | Open | Capture desktop/tablet/mobile evidence in a browser-enabled environment |
| SEC-110 | GitHub PAT used during this work was pasted into chat | High | Open | Rotate the PAT now; never reprint it; use a least-privilege token stored outside chat |

## P2 — hardening and debt

| ID | Finding | Status | Remediation |
| --- | --- | --- | --- |
| SEC-201 | Prettier/quote-style check fails repo-wide | Open | Normalize formatting in a dedicated commit |
| SEC-202 | Secret-at-rest key rotation workflow is undocumented in code | Open | Add key-version support and an offline re-encryption runbook |
| SEC-203 | Webhook secret rotation endpoint is absent | Open | Add explicit rotate endpoint that returns the new secret once and records an audit event |
| SEC-204 | Enterprise SSO integrations remain scaffolds | Open | Do not advertise SSO as complete until provider round-trips are verified |
| SEC-205 | Product validation target `2026-11-24` has passed | Overdue | Re-baseline the founder/product validation plan and record the new date honestly |
| SEC-206 | CI security results are not release-gating | Open | Require passing CodeQL, dependency, secret and SBOM gates for release branches |

## Execution order

1. Merge the P0 hardening branch only after full Go/web validation and review.
2. Rotate the exposed GitHub PAT and triage historical secrets.
3. Resolve npm audit highs/criticals and re-run build/tests.
4. Provision a disposable PostgreSQL instance and complete RLS or document an alternative isolation design.
5. Run backup/restore and incident-response drills.
6. Re-baseline the product validation date and publish the honest readiness status.
7. Only then consider a controlled hosted Enterprise pilot.

## Verified commands for this branch

```bash
go build ./...
go test ./...
go vet ./...
test -z "$(gofmt -l .)"
govulncheck ./...
```

Web validation must be re-run when frontend dependencies change:

```bash
cd web
npm run typecheck
npm run lint
CI=true npm test -- --watchAll=false
```

## Sign-off rule

The branch may be described as hardened only for the controls marked **Fixed in branch** with tests. The overall product remains `PARTIALLY IMPLEMENTED`; production Enterprise remains blocked.
