# Security Implementation Inventory

Audit date: 2026-11-30  
Branch: `security/rivicq-19-point-hardening`  
Baseline: `869acba` on `feature/rivicq-platform-modernization`  
Scope: Go API, PostgreSQL schema, authentication/authorization, tenant isolation, webhooks, payments, uploads, GitHub integration, frontend auth policy, build/deploy pipeline.

This inventory records what exists, what changed in this hardening branch, and what remains open. It does not treat a documented control as implemented unless code and tests support it.

## Status legend

- **Implemented** — code path exists and has a regression test or direct verification.
- **Partial** — control exists but has a meaningful gap or lacks live-environment proof.
- **Blocked** — requires external configuration, infrastructure, or a larger refactor.
- **Open** — known gap without an accepted implementation.

## Authentication and session lifecycle

| Control | Implementation | Evidence | Status |
| --- | --- | --- | --- |
| Password hashing | Argon2id with per-password salt and server-side policy | `internal/authn/password.go`, `authn_test.go` | Implemented |
| Password policy parity | Backend and frontend enforce 12–72 bytes, whitespace, common-password, class, email/org derivation rules | `internal/authn/password.go`, `web/src/utils/passwordPolicy.ts`, `web/src/pages/AuthPage.tsx` | Implemented |
| JWT verification | Issuer, audience, expiry and signing secret validated | `internal/authn/token.go`, `authn_test.go` | Implemented |
| Account disablement | Token is re-bound to current user state on every request | `internal/authn/middleware.go`, `internal/authn/enforce.go` | Implemented |
| Refresh/session revocation | Session lifecycle and revocation paths present | `internal/authn/service.go`, `internal/authn/handlers.go`, `internal/authn/store_sql.go` | Partial — no live multi-session integration test |
| Query-string tokens | Allowed only on `GET /api/v1/scans/:id/stream` for EventSource; ignored everywhere else | `internal/authn/query_token.go`, `query_token_test.go` | Implemented in hardening branch |
| Bootstrap password | Known development defaults refused in production | `internal/api/shared/standard_auth.go` | Implemented |
| Demo identities in production | Startup now refuses `DEMO_MODE` in a production runtime | `internal/api/shared/standard_auth.go` | Implemented in hardening branch |
| OAuth providers | Google/GitHub routes exist with state/domain checks | `internal/api/shared/google_oauth.go`, `github_oauth.go` | Partial — provider credentials and live callback not verified |

## Authorization

| Control | Implementation | Evidence | Status |
| --- | --- | --- | --- |
| Deny-by-default API gate | `EnforceAuth` rejects any `/api/v1` route not on the public allow-list | `internal/authn/enforce.go`, `internal/auth/public_routes.go` | Implemented |
| Public route allowlist | Explicit method/path allowlist, no prefix wildcards for protected mutations | `internal/auth/public_routes.go`, `public_routes_test.go` | Implemented |
| Route permission model | Central read/write permission table with fail-closed unmapped mutations | `internal/auth/route_permissions.go`, `route_permissions_test.go` | Implemented |
| Role model | Canonical `viewer`, `analyst`, `operator`, `admin`; aliases normalized | `internal/auth/rbac.go`, `permissions.go` | Implemented |
| API-key authorization | Role is validated, normalized, and permissions are bound into the request context | `internal/api/enterprise/apikeys.go`, `apikeys_hardening_test.go` | Implemented in hardening branch |
| API-key lifecycle | Create/list/update/revoke; update/revoke now return 404 when no tenant row matched | `internal/api/enterprise/apikeys.go` | Implemented in hardening branch |
| Short API-key panic | Keys shorter than the prefix length are rejected before slicing | `internal/api/enterprise/apikeys.go` | Implemented in hardening branch |

## Tenant isolation

| Control | Implementation | Evidence | Status |
| --- | --- | --- | --- |
| JWT/API-key tenant binding | Tenant comes from authenticated state, never from caller headers | `internal/authn/middleware.go`, `internal/tenant/context.go` | Implemented |
| Mutating tenant fail-closed | Mutations use `mutatingTenantIDFor` or `jwtTenantOrAbort` | `internal/api/enterprise/tenancy.go`, `tenant_audit_test.go` | Implemented |
| Prior IDOR remediation | Security events, cloud accounts, CNCF tools, attestations, Terraform resources and compliance controls include tenant predicates | `internal/api/enterprise/*.go`, `tenant_scoped_queries_test.go` | Implemented |
| SSO write handlers | SAML and LDAP configuration now use `mutatingTenantIDFor` | `internal/api/enterprise/handlers.go` | Implemented in hardening branch |
| PostgreSQL RLS | Schema/pool architecture does not set `app.tenant_id` per request and the app uses table-owner privileges | `internal/database/*` | Blocked — do not claim RLS |
| Live tenant separation | No multi-tenant PostgreSQL instance available in this work | — | Blocked by environment |

## Input validation and bounded resource use

| Control | Implementation | Evidence | Status |
| --- | --- | --- | --- |
| Global request body cap | 4 MiB default middleware, with firmware/identity upload routes exempted because they enforce larger caps | `internal/middleware/bodylimit.go`, `bodylimit_test.go` | Implemented in hardening branch |
| Firmware upload cap | 68 MiB with `http.MaxBytesReader` | `internal/api/shared/artifact_analysis.go` | Implemented |
| Identity upload cap | 36 MiB with `http.MaxBytesReader` | `internal/api/shared/artifact_analysis.go` | Implemented |
| Payment webhook body cap | 1 MiB before signature verification | `internal/platform/handlers.go` | Implemented in hardening branch |
| Webhook URL validation | HTTP(S) only, no credentials, public target policy, redirects denied | `internal/api/enterprise/webhooks.go`, `webhooks_hardening_test.go` | Implemented in hardening branch |
| Webhook event validation | Normalized, bounded, character-limited, deduplicated | `internal/api/enterprise/webhooks.go`, `webhooks_hardening_test.go` | Implemented in hardening branch |
| API-key name/scope validation | Bounded names, canonical roles, bounded/deduplicated scopes | `internal/api/enterprise/apikeys.go`, `apikeys_hardening_test.go` | Implemented in hardening branch |
| GitHub owner/repo validation | Rejects extra path segments, traversal and query injection; URL path segments escaped | `internal/api/shared/github_scanning.go`, `github_scanning_test.go` | Implemented in hardening branch |
| GitHub webhook replay/size | HMAC before parsing, 1 MiB cap, delivery replay cache, bounded scan queue | `internal/api/shared/github_scanning.go` | Implemented |
| General schema validation | Handlers use typed JSON binding; coverage is not exhaustive | Various | Partial |

## SSRF and outbound requests

| Control | Implementation | Evidence | Status |
| --- | --- | --- | --- |
| Scanner target policy | Blocks loopback/private/link-local/metadata, port allowlist | `internal/discovery/target_policy.go` | Implemented |
| DNS-pinned dialer | Resolves once, rejects blocked answers, dials the validated IP | `internal/discovery/safe_dial.go` | Implemented |
| Webhook SSRF | Webhook validation and safe transport use the target policy | `internal/api/enterprise/webhooks.go` | Implemented in hardening branch |
| Webhook redirects | Redirects are not followed | `internal/api/enterprise/webhooks.go` | Implemented in hardening branch |
| Webhook response bounds | Response body read capped at 8 KiB and stored capped at 1 KiB | `internal/api/enterprise/webhooks.go` | Implemented in hardening branch |
| Webhook private-network override | `RIVICQ_WEBHOOK_ALLOW_PRIVATE_NETWORKS=true` is an explicit operator opt-in; keep off in production | `internal/api/enterprise/webhooks.go` | Implemented with operator caveat |

## Webhooks and payments

| Control | Implementation | Evidence | Status |
| --- | --- | --- | --- |
| Payment webhook fail-closed | Payments are only “configured” with a webhook secret; missing secret returns not-live/bad-signature | `internal/platform/payments.go`, `platform_test.go` | Implemented in hardening branch |
| Payment signature constant-time compare | HMAC-SHA256 compared with `hmac.Equal` | `internal/platform/payments.go` | Implemented |
| Payment idempotency | Event IDs are de-duplicated | `internal/platform/payments.go`, `platform_test.go` | Implemented |
| Webhook secret generation | 32 random bytes from `crypto/rand` | `internal/api/enterprise/webhooks.go` | Implemented in hardening branch |
| Webhook secret at rest | AES-256-GCM when `RIVICQ_WEBHOOK_ENCRYPTION_KEY` is set; production startup/creation refuses without it | `internal/api/enterprise/webhooks.go`, `webhooks_hardening_test.go` | Implemented in hardening branch |
| Legacy plaintext secrets | Existing rows without the `enc:v1:` prefix remain readable; rotate/recreate before production | `internal/api/enterprise/webhooks.go` | Open — migration/rotation required |
| Webhook delivery record tenant scope | Delivery list joins webhooks on tenant | `internal/api/enterprise/webhooks.go` | Implemented |

## Transport and browser security

| Control | Implementation | Evidence | Status |
| --- | --- | --- | --- |
| Security headers | `nosniff`, `DENY`, referrer policy, permissions policy, HSTS, no-store | `internal/middleware/security.go` | Implemented |
| API CSP | `default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'` | `internal/middleware/security.go`, `bodylimit_test.go` | Implemented in hardening branch |
| Deprecated XSS header | `X-XSS-Protection: 0` | `internal/middleware/security.go` | Implemented in hardening branch |
| CORS | Explicit origins, credentials only after origin match, local dev only outside production | `internal/middleware/cors.go`, `cors_test.go` | Implemented |
| Trusted proxies | Empty unless `TRUSTED_PROXIES` is configured | `internal/middleware/middleware.go` | Implemented |
| Rate limiting | Process-local API rate limit plus login attempt limits | `internal/middleware/ratelimit.go`, `internal/authn/handlers.go` | Partial — not distributed |

## Audit, logging and data protection

| Control | Implementation | Evidence | Status |
| --- | --- | --- | --- |
| Request IDs | Generated and returned | `internal/middleware/middleware.go` | Implemented |
| Sensitive query redaction | Token/secret/password/signature keys redacted from audit logs | `internal/middleware/audit.go`, `audit_test.go` | Implemented |
| Audit events | Request/security events written to database when available | `internal/middleware/audit.go` | Partial — no external immutable sink |
| Secret scanning | Gitleaks configured; historical matches still untriaged | CI workflows | Partial |
| Backups | No automated verified restore in this work | — | Blocked by environment |

## Build, dependency and deployment controls

| Control | Implementation | Evidence | Status |
| --- | --- | --- | --- |
| Go vulnerability scan | `govulncheck ./...` previously clean for reachable issues | `docs/engineering/SECURITY_AUDIT.md` | Partial — re-run before release |
| Go static analysis | `go vet ./...` available | CI/local | Implemented |
| gosec | CI available; 80 prior findings mostly fixtures/false positives | `docs/engineering/SECURITY_AUDIT.md` | Partial — triage required |
| npm audit | 58 prior findings (9 low, 14 moderate, 32 high, 3 critical) | `docs/engineering/SECURITY_AUDIT.md` | Open |
| CodeQL/DAST/Snyk | Workflows present | `.github/workflows/` | Partial — results not all reviewed |
| Static Pages isolation | Public demo is static and does not activate billing or backend writes | `scripts/`, `docs/GITHUB_ACTIONS_AND_PAGES.md` | Implemented |
| Production Enterprise | External providers, DB, HSM/quantum/billing identities not configured | — | Blocked |

## Current product position

`PARTIALLY IMPLEMENTED — controlled pilot ready for static cryptographic inventory; production Enterprise remains BLOCKED BY EXTERNAL CONFIGURATION.`

Control mappings are not certifications. This inventory is not a compliance attestation.
