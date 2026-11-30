# Comprehensive Security Review

Date: 2026-11-30  
Repository: `RivicQ/RivicQ_CSPM_EaaS`  
Branch reviewed: `security/rivicq-19-point-hardening` (from `869acba`)  
Reviewer mode: source review, targeted regression tests, build/test validation. No live production or customer environment was touched.

## Executive verdict

The API has a credible deny-by-default authentication and authorization foundation, and this branch closes several high-impact gaps in webhooks, payments, token handling, API keys, request limits and security headers. The static Pages demo and controlled pilot inventory remain supportable.

Production Enterprise and hosted EaaS are still blocked. The largest remaining issues are architectural or operational: PostgreSQL row-level security is not enforced, dependencies have unresolved high/critical advisories, historical secret findings are not fully triaged, and no live multi-tenant, backup/restore or provider integration validation has been performed.

Official status: `PARTIALLY IMPLEMENTED — controlled pilot ready for static cryptographic inventory; production Enterprise remains BLOCKED BY EXTERNAL CONFIGURATION.`

## Scope

Reviewed:

- Authentication, JWT/session lifecycle, password policy.
- Public-route allowlist, route-permission table, RBAC and API keys.
- Tenant resolution, mutating-handler fail-closed rules, prior IDOR fixes.
- Webhook create/update/delete/test/delivery paths.
- Payment checkout and webhook verification.
- Request bounds, upload caps, GitHub scanning and webhook ingestion.
- Security headers, CSP, CORS, trusted proxies, rate limiting, audit logging.
- Database migrations, Enterprise schema alignment, RLS feasibility.
- CI/security workflows and dependency posture.
- Static Pages deployment isolation.

Not reviewed exhaustively:

- Every handler in the repository.
- Live database query plans and privilege grants.
- External provider internals (AWS/GCP/Azure/IBM/Stripe/Zoho/OIDC/HSM/quantum).
- Frontend runtime XSS beyond CSP and React escaping assumptions.
- Legal/compliance certification.

## Attack-surface summary

| Surface | Entry point | Main risk | Current posture |
| --- | --- | --- | --- |
| Login/registration | `/api/v1/auth/*` | credential stuffing, weak policy, session theft | Argon2id, policy parity, rate limits; shared rate-limit store still needed |
| Authenticated API | `/api/v1/*` | broken access control, IDOR | Deny-by-default gate plus permission table plus tenant predicates |
| API keys | `/api/v1/api-keys` | over-broad role, leaked key | Role/scope validation and permission binding; hashed at rest |
| Scan progress SSE | `/api/v1/scans/:id/stream` | token leakage in URL | Query token allowed only here; audit redaction remains important |
| Webhook administration | `/api/v1/webhooks` | SSRF, secret disclosure, cross-tenant writes | SSRF policy, encrypted secrets, tenant row checks, bounded reads |
| Payment webhook | `/api/v1/billing/webhooks` | forged payment events | Fail-closed HMAC and 1 MiB cap |
| GitHub webhook | `/api/v1/github/webhook` | forged/replayed deliveries, SSRF via repo names | HMAC before parse, replay cache, bounded scan queue, name validation |
| File uploads | `/api/v1/firmware/*`, `/api/v1/identity/*` | memory exhaustion, parser abuse | Explicit larger caps; parser fuzzing/limits remain a follow-up |
| Scanner egress | discovery/scanner paths | SSRF/DNS rebinding | Target policy plus pinned dialer |
| Ops probes | `/healthz`, `/readyz` | false readiness | Demo mode returns not-ready |
| Static demo | GitHub Pages | accidental write/billing activation | Static-only deployment, no backend secrets |

## Findings closed in this branch

1. **Payment webhook signature bypass** — `Configured()` no longer treats a Stripe key alone as a live webhook integration. A missing webhook secret fails closed.
2. **Webhook SSRF** — URLs must be HTTP(S), contain no credentials, pass the discovery target policy, and are checked again at delivery. Redirects are denied. The transport pins resolved addresses.
3. **Webhook secret weakness** — secrets use 32 random bytes and are AES-256-GCM encrypted at rest when the key is configured. Production creation refuses without the key.
4. **Webhook cross-tenant false success** — update/delete now check `RowsAffected` and return 404.
5. **Query-token leakage** — `?access_token=` works only for the SSE scan stream.
6. **Permissive API CSP** — API responses use a deny-all CSP suitable for JSON, not a browser-app CSP.
7. **Unbounded bodies** — a 4 MiB global cap protects API handlers; upload routes keep their explicit larger caps; the payment webhook is capped at 1 MiB.
8. **API-key authorization gap** — roles are validated, permissions are bound, short keys cannot panic the handler, and missing rows return 404.
9. **GitHub URL interpolation** — owner/repo/path values are validated and escaped.
10. **SSO write-path tenant fallback** — SAML/LDAP configuration uses the fail-closed tenant resolver.
11. **Production demo identity exposure** — production startup now refuses demo mode.

## Verification performed

Passed:

```bash
go build ./...
go test ./...
go vet ./...
test -z "$(gofmt -l .)"
```

Targeted regression tests added:

- `internal/middleware/bodylimit_test.go`
- `internal/authn/query_token_test.go`
- `internal/api/enterprise/webhooks_hardening_test.go`
- `internal/api/enterprise/apikeys_hardening_test.go`
- `internal/platform/platform_test.go`
- `internal/api/shared/github_scanning_test.go`

Prior validation also completed frontend typecheck/lint, 37 web suites / 131 tests, and 166 Pages verifier checks. Frontend validation must be repeated if web dependencies change.

## Residual risks

### High

- **RLS is not enforced.** The application uses table-owner access and a pooled `*sql.DB`; per-request `app.tenant_id` context is not wired. Application-level tenant predicates remain the current control. A DB refactor and live tests are required before claiming database-enforced isolation.
- **Dependency advisories.** Prior `npm audit` reports 32 high and 3 critical production findings. Prior `govulncheck` was clean for reachable Go issues, but must be re-run at release.
- **Historical secrets.** Gitleaks found 759 redacted matches. The exposed GitHub PAT used during this work must be rotated.
- **No live multi-tenant verification.** Tests are source-level or in-memory for tenancy. A disposable PostgreSQL instance is required.

### Medium

- Process-local rate limiting is bypassable across replicas.
- Audit logs lack an immutable external sink.
- Legacy plaintext webhook secrets remain until recreated/re-encrypted.
- gosec findings are not fully triaged.
- Backup/restore and incident drills have not been executed.
- OAuth/SSO/provider integrations are not live-verified.

### Low

- Repo-wide formatting check is failing on pre-existing style mismatches.
- Browser screenshot evidence at requested widths is unavailable.
- Some external integrations are honest scaffolds and must not be marketed as complete.

## Security sign-off

This branch is a meaningful hardening step and is suitable for review and controlled pilot use of static cryptographic inventory. It is not a production Enterprise security certification. The unresolved high-severity items above must be closed or explicitly accepted by the system owner before any hosted production launch.
