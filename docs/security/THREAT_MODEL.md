# Threat Model

Date: 2026-11-30  
System: RivicQ CSPM / cryptographic inventory and EaaS  
Method: asset/actor/boundary review with STRIDE and concrete abuse cases.

## Assets

- Cryptographic inventory (CBOM), scan results, findings and reports.
- Tenant identity, users, roles, sessions, API keys, webhook secrets.
- Cloud/CNCF/Terraform/attestation configuration and metadata.
- Payment and billing events.
- Audit logs and operational telemetry.
- Source firmware/identity artifacts uploaded for analysis.
- Signing keys, provider credentials, database credentials and license material.

## Actors

| Actor | Capability | Trust |
| --- | --- | --- |
| Anonymous internet | Public endpoints, static demo, provider webhooks | Untrusted |
| Authenticated viewer/analyst | Read inventory, start allowed scans | Low privilege |
| Operator | Write inventory, configure integrations/webhooks | Medium privilege |
| Tenant admin | Manage users, API keys, tenant settings | High privilege within one tenant |
| Platform operator | Deploy, configure secrets, operate DB | Highly trusted but human-error prone |
| External provider | Stripe, GitHub, OIDC, cloud/HSM/quantum APIs | Authenticated by secrets/signatures |
| Attacker with a leaked token/key | Replay or abuse a valid identity | Hostile until revoked |
| Supply-chain attacker | Dependency, CI action, container or build artifact | Hostile |

## Trust boundaries

1. Browser/static Pages → API over HTTPS/CORS.
2. Internet → public API routes and provider webhooks.
3. API → PostgreSQL.
4. API → outbound HTTP(S): scanners, webhooks, OAuth, cloud/quantum providers.
5. API → uploaded artifact parsers.
6. CI/CD → repository, registries and deployment environment.
7. Operator workstation → production secrets and database.

## Assumptions

- TLS terminates at a trusted proxy or the service itself; `TRUSTED_PROXIES` is configured correctly.
- Production PostgreSQL uses TLS and least-privilege credentials.
- `JWT_SECRET`, provider keys, webhook encryption key, DB credentials and license material are injected by a secret manager, never committed.
- Frontend code is untrusted for authorization decisions; server-side checks decide access.
- Static demo data is labeled and never mixed with customer data.
- No production deployment or customer data was used during this audit.

## STRIDE analysis

| Threat | Example | Existing control | Residual gap |
| --- | --- | --- | --- |
| Spoofing | Forged payment or GitHub webhook | HMAC verification, fail-closed secret configuration, replay cache | Ensure secrets are strong and rotated |
| Spoofing | Stolen JWT/API key | Short-lived access tokens, revocation, key hashing, account disablement | No anomaly detection or device binding |
| Tampering | Cross-tenant row update by ID | Tenant predicates, fail-closed tenant resolver, 404 checks | RLS not enforced at DB layer |
| Tampering | Webhook URL changed to internal target | URL validation and safe dialer | Legacy rows must be validated at delivery (now done) |
| Repudiation | Admin denies changing a key/webhook | Audit events, request IDs | No immutable external audit sink |
| Information disclosure | Token in URL/access logs | Query token restricted to SSE; sensitive query redaction | Proxy/browser history still sees SSE token |
| Information disclosure | Webhook secret in DB dump | AES-GCM at rest with key | Legacy plaintext rows and key rotation |
| Denial of service | Huge JSON/upload/webhook body | Body caps, upload caps, rate limits, bounded scan queue | Rate limit is process-local |
| Denial of service | Many webhook deliveries | Delivery timeout, bounded response, connection limits | No distributed queue/backpressure |
| Elevation of privilege | API key with unchecked role | Role validation and permission binding | Role changes need re-auth/audit review |
| Elevation of privilege | SSRF to metadata service | Target policy, DNS-pinned dialer, redirect denial | Operator override can allow private nets |
| Supply chain | Malicious npm/Go dependency | Lockfiles, audits, CodeQL/Snyk workflows | High/critical npm findings remain |

## Abuse cases and required behavior

1. **Anonymous forges `payment_succeeded`.**
   - Must return 401 or 501, never accept.
   - Current: fail-closed HMAC; missing secret is not configured.

2. **Operator creates a webhook to `http://169.254.169.254/...`.**
   - Must reject at create/update and at delivery.
   - Current: target policy blocks link-local/metadata.

3. **Attacker creates a public webhook that redirects to an internal host.**
   - Must not follow the redirect.
   - Current: redirects disabled.

4. **Leaked JWT is placed in a URL query for a non-stream route.**
   - Must be ignored.
   - Current: query token only for scan stream.

5. **Viewer attempts to delete a tenant resource by guessing a UUID.**
   - Must return 403/404 and never affect another tenant.
   - Current: authenticated tenant predicate and permission gate; live DB test pending.

6. **API key with role `superuser` is created.**
   - Must be rejected.
   - Current: canonical role validation.

7. **Oversized body is sent to a JSON endpoint.**
   - Must return 413 without exhausting memory.
   - Current: 4 MiB cap; upload routes retain explicit caps.

8. **Demo mode is enabled in production.**
   - Must not expose demo identities.
   - Current: production startup refuses demo mode.

9. **Webhook secret is dumped from the database.**
   - Must not reveal a usable secret when encryption is enabled.
   - Current: AES-GCM `enc:v1:` format; legacy rows need migration.

10. **Attacker supplies `owner/../repo` to the GitHub scanner.**
    - Must reject before building an API URL.
    - Current: owner/repo validation and path escaping.

## Out of scope

- Physical security and cloud account compromise.
- Provider-side vulnerabilities outside RivicQ control.
- Legal/compliance certification.
- DDoS mitigation at the edge.
- Malware analysis of uploaded firmware beyond parser bounds and isolation.

## Review triggers

Revisit this model when adding: a new public route, a new outbound integration, a new upload format, a new auth factor, a database access-layer change, a new tenant model, or a production deployment topology change.
