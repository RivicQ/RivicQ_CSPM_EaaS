# Security Testing

Date: 2026-11-30  
Branch: `security/rivicq-19-point-hardening`

## Test layers

| Layer | Purpose | Command | Current result |
| --- | --- | --- | --- |
| Build | Compile every package | `go build ./...` | Passed |
| Go unit/integration | Handler, middleware, auth, tenancy, webhook and payment behavior | `go test ./...` | Passed |
| Go static analysis | Suspicious constructs and vet checks | `go vet ./...` | Passed |
| Formatting | Deterministic Go source | `test -z "$(gofmt -l .)"` | Passed |
| Go vulnerabilities | Reachable module advisories | `govulncheck ./...` | Previously clean for reachable issues; re-run at release |
| Go security lint | gosec rules | `gosec -quiet ./...` | 80 prior findings, mostly fixtures/false positives; triage open |
| Secret scan | Credential patterns | `gitleaks detect --no-git --redact` | 759 prior redacted matches; triage open |
| Frontend typecheck | Type safety | `cd web && npm run typecheck` | Previously passed |
| Frontend lint | React/TS rules | `cd web && npm run lint` | Previously passed |
| Frontend tests | UI and policy behavior | `cd web && CI=true npm test -- --watchAll=false` | Previously 37 suites / 131 tests passed |
| Dependency audit | npm production advisories | `cd web && npm audit --omit=dev --audit-level=high` | 58 prior findings (9 low, 14 moderate, 32 high, 3 critical) |
| Pages verification | Static route/asset integrity | `scripts/verify-pages-build.sh` | 166 checks passed on published build |

## Regression tests added by this branch

### Payment fail-closed

`internal/platform/platform_test.go::TestPaymentWebhookFailsClosedWithoutWebhookSecret`

Covers: a Stripe key without `RIVICQ_PAYMENTS_WEBHOOK_SECRET` is not configured and the webhook is refused.

### Webhook hardening

`internal/api/enterprise/webhooks_hardening_test.go`

Covers:

- loopback, localhost, metadata, file scheme and URL-credential rejection;
- public HTTPS acceptance;
- event normalization, deduplication and character rejection;
- random secret format and uniqueness;
- AES-GCM secret round trip and tamper detection;
- production refusal when the encryption key is absent.

### Query-token restriction

`internal/authn/query_token_test.go`

Covers: only `GET /api/v1/scans/:id/stream` may use `?access_token=`; other routes and methods ignore it.

### Body limits and headers

`internal/middleware/bodylimit_test.go`

Covers: oversized JSON → 413; firmware upload route bypasses the generic cap; API CSP has no `unsafe-*`; `X-XSS-Protection: 0`.

### API-key validation

`internal/api/enterprise/apikeys_hardening_test.go`

Covers: canonical roles, unknown role rejection, scope deduplication and comma-injection rejection.

### GitHub repository validation

`internal/api/shared/github_scanning_test.go`

Covers: extra path segments, traversal, query injection and path escaping.

## Existing security regression tests

- `internal/api/enterprise/tenant_audit_test.go` — mutating handlers must fail closed on missing tenant.
- `internal/api/enterprise/tenant_scoped_queries_test.go` — high-risk queries must include tenant predicates.
- `internal/database/enterprise_schema_test.go` — additive Enterprise schema alignment.
- `internal/auth/route_permissions_test.go` — route permission mapping and fail-closed mutations.
- `internal/auth/public_routes_test.go` — public route allowlist.
- `internal/middleware/cors_test.go` — CORS production behavior.
- `internal/middleware/audit_test.go` — sensitive query redaction.
- `tests/scan_tenant_isolation_test.go` — scan/report tenant isolation.

## Manual and live tests still required

1. Disposable PostgreSQL with two tenants:
   - cross-tenant read by UUID;
   - cross-tenant update/delete by UUID;
   - API-key tenant binding;
   - RLS policy behavior if implemented.
2. Backup/restore drill into an isolated database.
3. Webhook delivery to a controlled receiver:
   - valid signature;
   - invalid signature;
   - redirect attempt blocked;
   - internal address blocked;
   - response body truncation.
4. Payment webhook with a controlled HMAC secret:
   - valid event accepted;
   - duplicate event idempotent;
   - missing/invalid signature rejected;
   - oversized payload rejected.
5. OAuth/SSO callback round trip with real test tenants.
6. Browser checks at desktop/tablet/mobile widths with a real browser.
7. Rotate and verify the exposed GitHub PAT and any historical secrets.

## Release gate

A production release requires:

```bash
go build ./...
go test ./...
go vet ./...
test -z "$(gofmt -l .)"
govulncheck ./...
cd web && npm run typecheck && npm run lint && CI=true npm test -- --watchAll=false
```

Plus: npm high/critical review, gitleaks triage, gosec triage, and the live tests above. Passing unit tests alone is not a production security sign-off.
