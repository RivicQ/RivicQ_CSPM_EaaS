# Security Configuration

Date: 2026-11-30  
Do not place real secret values in this document, tickets, chat, logs, or committed `.env` files.

## Runtime mode

| Variable | Purpose | Production expectation |
| --- | --- | --- |
| `RIVICQ_ENV`, `CRYPTOBOM_ENV`, `APP_ENV`, `ENV` | Explicit runtime mode | Set exactly one to `production` (or `prod`) |
| `DEMO_MODE`, `RIVICQ_ALLOW_DEMO_MODE` | Enable labeled demo identity/data | Must be unset in production; startup refuses demo mode in a production runtime |
| `PORT`, `CRYPTOBOM_PORT` | Listen port | Set by the platform |

## Database

| Variable | Purpose | Production expectation |
| --- | --- | --- |
| `DATABASE_URL` | PostgreSQL DSN | Preferred; must include `sslmode=require`, `verify-ca`, or `verify-full` |
| `CRYPTOBOM_DB_HOST/PORT/USER/PASSWORD/NAME` | Component DSN fallback | Use only when `DATABASE_URL` is not used |
| `CRYPTOBOM_DB_SSLMODE` | TLS mode for component DSN | `verify-full` preferred; production rejects `disable`/`allow` |

Behavior added in this branch: production refuses a database DSN whose TLS mode is missing, `disable`, or `allow`. The default component-DSN mode becomes `require` in production instead of `disable`.

Use a least-privilege application role. Do not run the app as the database owner in production if RLS is later introduced. Never log the DSN.

## Authentication

| Variable | Purpose | Production expectation |
| --- | --- | --- |
| `AUTH_JWT_SECRET` or `JWT_SECRET` | Token signing secret, minimum 32 bytes | Random, secret-manager managed, rotated with a planned invalidation |
| `AUTH_JWT_ISSUER`, `AUTH_JWT_AUDIENCE` | Token binding | Stable values unique to the environment |
| `AUTH_ACCESS_TTL`, `AUTH_REFRESH_TTL` | Token lifetimes | Short access TTL; refresh TTL based on risk |
| `AUTH_MAX_FAILED_LOGINS`, `AUTH_LOGIN_LOCKOUT` | Login lockout | Keep enabled |
| `AUTH_BOOTSTRAP_EMAIL/PASSWORD/ROLE` | Initial admin | One-time bootstrap; strong unique password; rotate after first login |
| `AUTH_ALLOW_REGISTRATION` | Self-registration | Disable unless the product flow requires it |
| `AUTH_REQUIRE_VERIFICATION` | Email verification | Enable when email delivery is configured |
| `AUTH_ALLOWED_DOMAINS` | OAuth domain allowlist | Restrict to customer domains |

Known development bootstrap passwords are refused in production.

## Webhooks and payments

| Variable | Purpose | Production expectation |
| --- | --- | --- |
| `RIVICQ_WEBHOOK_ENCRYPTION_KEY` | 32-byte AES-256-GCM key for webhook secrets at rest | Required; base64 or hex encoded; managed and backed up |
| `RIVICQ_WEBHOOK_ALLOW_PRIVATE_NETWORKS` | Permit private webhook destinations | Keep unset; development/testing only |
| `RIVICQ_PAYMENTS_WEBHOOK_SECRET` | HMAC secret for payment webhook events | Required for a live payment adapter |
| `RIVICQ_PAYMENTS_PROVIDER` | Provider label | Set to the real provider |
| `STRIPE_SECRET_KEY` | Provider API key | Does not by itself make webhooks live |

A Stripe key alone does not configure payments. Payment webhooks fail closed until the webhook secret is present. Webhook creation fails in production if `RIVICQ_WEBHOOK_ENCRYPTION_KEY` is absent.

## Network and browser policy

| Variable | Purpose | Production expectation |
| --- | --- | --- |
| `TRUSTED_PROXIES` | Comma-separated trusted proxy CIDRs/IPs | Set only for the real ingress; empty means trust none |
| `CORS_ORIGINS` | Additional allowed browser origins | Exact HTTPS origins only; never `*` with credentials |
| `RIVICQ_GITHUB_WEBHOOK_SECRET` | GitHub webhook HMAC secret | Required before enabling the GitHub webhook |
| `RIVICQ_GITHUB_WEBHOOK_MAX_BYTES` | GitHub webhook body cap | Keep bounded |
| `RIVICQ_WEBHOOK_REPLAY_TTL_SECONDS` | GitHub delivery replay window | Keep nonzero |

Security headers are fixed in code:

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `X-XSS-Protection: 0`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none';`
- HSTS with `includeSubDomains; preload`
- `Cache-Control: no-store`

The API CSP is intentionally stricter than a browser-app CSP because the API returns JSON, not HTML.

## Scanner and upload policy

| Variable | Purpose | Production expectation |
| --- | --- | --- |
| `RIVICQ_SCAN_ALLOW_LOCAL_PATHS` | Enable filesystem scanning | Off unless explicitly required |
| `RIVICQ_SCAN_LOCAL_PATH_ROOTS` | Allowed local roots | Absolute, minimal, read-only roots |
| `RIVICQ_SCAN_ALLOW_PRIVATE_NETS` | Permit private scan targets | Off for hosted multi-tenant |
| `RIVICQ_SCAN_ALLOWED_HOSTS` | Exact host allowlist | Prefer allowlisting for hosted use |

Global JSON bodies are capped at 4 MiB. Firmware analysis keeps a 68 MiB cap and identity analysis a 36 MiB cap. Do not add a smaller outer cap for those routes without re-testing artifacts.

## Logging and provider secrets

- Never log authorization headers, cookies, tokens, bearer values, webhook secrets, provider keys, DB passwords or license material.
- Sensitive query keys are redacted by middleware, but the safest design is to keep secrets out of URLs.
- The SSE stream is the only route where an access token may appear in the query string.
- Store provider credentials and license material in a secret manager with access review and rotation.

## Pre-deployment checklist

1. Production mode is explicit.
2. Demo mode is unset.
3. `DATABASE_URL` uses TLS with a strong mode.
4. Auth signing secret is at least 32 random bytes.
5. Bootstrap password is strong and one-time.
6. Webhook encryption key is present and backed up.
7. Payment and GitHub webhook secrets are configured.
8. CORS origins are exact HTTPS origins.
9. Trusted proxies match the ingress.
10. Scanner private/local options are off unless explicitly required.
11. Rate limiting and audit logging are wired to production infrastructure.
12. Secret-manager access and rotation ownership are recorded.
