# Security Operations

Date: 2026-11-30  
Scope: operating the RivicQ API and its security controls. This is a runbook, not proof that the controls have been exercised against production.

## Ownership

| Area | Owner | Required evidence |
| --- | --- | --- |
| Application security | Security lead | Review record, test evidence, findings disposition |
| Production deployment | Platform owner | Change ticket, rollback plan, health checks |
| Secrets | Security/platform lead | Secret-manager audit trail, rotation record |
| Database | Platform owner/DBA | Backup record, restore drill, access review |
| Incident response | Security lead | Incident log, timeline, corrective actions |
| Dependency updates | Engineering lead | Audit results, lockfile diff, test run |

## Logging and monitoring

Monitor at minimum:

- Authentication failures and lockouts by source/account.
- Authorization failures (`403`) and permission-not-defined responses.
- `401` spikes, especially on webhook and SSE routes.
- `413` spikes from body limits.
- Webhook delivery failures, non-2xx responses and redirect blocks.
- Payment webhook signature failures and duplicate events.
- Database connection errors and readiness `503`.
- Scanner target-policy blocks and egress anomalies.
- Secret/config changes and bootstrap events.
- Queue saturation in GitHub webhook scanning.

Alerts should page for authentication bypass indicators, cross-tenant access attempts, payment webhook forgeries, metadata/private-network egress attempts, and prolonged readiness failure.

## Audit log handling

- Keep request IDs on every response and in logs.
- Redact authorization, cookies, tokens, signatures, passwords and secret query values.
- Do not log request bodies for auth, payment, webhook or upload routes.
- Export audit events to append-only storage for production; local database rows alone are not tamper-evident.
- Define retention consistent with customer and legal obligations.

## Secret rotation

### Auth signing secret

1. Schedule rotation during a controlled window.
2. Deploy the new secret.
3. Expect existing access tokens to fail validation; refresh or re-authenticate sessions.
4. Verify login, refresh, logout and API-key flows.
5. Record the rotation and the invalidation window.

### Webhook encryption key

1. Generate a new 32-byte key in the secret manager.
2. Recreate or re-encrypt existing webhook secrets under the new key.
3. Do not delete the old key until all rows use the new format.
4. Verify test delivery for at least one webhook per tenant.
5. Record key versions and the re-encryption run.

### Provider credentials

- Rotate payment, GitHub, OAuth, cloud, email and quantum/HSM credentials independently.
- Disable the old credential only after the new one is verified.
- Review provider audit logs for use of the old credential after rotation.

## Webhook operations

- Treat webhook URLs as untrusted input.
- Keep `RIVICQ_WEBHOOK_ALLOW_PRIVATE_NETWORKS` unset in production.
- Reject HTTP where the provider supports HTTPS.
- Do not follow redirects.
- Review delivery failures and response truncation.
- Rotate a secret immediately if it may have been exposed.
- Investigate repeated 401/403 responses from a receiver as a possible secret mismatch or forgery attempt.

## Payment operations

- A live payment webhook requires `RIVICQ_PAYMENTS_WEBHOOK_SECRET`.
- Never update entitlements from an unverified event.
- Monitor duplicate event IDs and signature failures.
- Keep card data out of RivicQ APIs; use provider-hosted checkout only.

## Dependency and patch cadence

- Critical/high advisories: triage immediately; patch or mitigate within the owner-approved window.
- Medium: scheduled release train.
- Re-run Go, npm, secret and container scans on every release branch.
- Do not release with unresolved critical advisories unless a written exception exists.
- Track end-of-life runtime and framework versions.

## Access review

- Production access is least privilege and MFA-protected.
- Separate deploy, database, secret-manager and customer-data access.
- Review human and machine access on a fixed cadence.
- Remove access immediately on role change or departure.
- Never share personal credentials; use named accounts and audited break-glass access.

## Backup and readiness linkage

Security operations depend on restore capability. See `BACKUP_AND_RECOVERY.md`. A backup that has never been restored is an unverified assumption.

## Change management

Every production change should include:

1. Security impact and affected trust boundaries.
2. Test evidence.
3. Rollback plan.
4. Migration plan for schema/data changes.
5. Post-deploy verification.
6. Owner approval.

## Incident handoff

When an alert meets the incident threshold, switch to `INCIDENT_RESPONSE.md`. Preserve evidence before rotating or deleting anything, unless immediate containment requires otherwise.
