# Incident Response

Date: 2026-11-30  
This runbook is a starting point. It has not been validated with a live production drill.

## Severity

| Severity | Examples | Target first response |
| --- | --- | --- |
| SEV-1 | Confirmed cross-tenant data exposure, auth bypass, payment forgery, signing-key compromise, destructive database event | Immediate; page security and platform owners |
| SEV-2 | Suspected tenant boundary failure, webhook SSRF, leaked privileged token, sustained auth outage | Within 1 hour |
| SEV-3 | Repeated provider webhook failures, dependency critical advisory, rate-limit bypass | Same business day |
| SEV-4 | Low-risk misconfiguration, scanner finding, documentation gap | Planned remediation |

## Roles

- **Incident commander** — owns timeline, decisions and communications.
- **Security lead** — containment, evidence, credential rotation.
- **Platform/DBA** — database, infrastructure, logs, restore.
- **Engineering** — code fix, test, deployment.
- **Communications/legal** — customer and regulator notification if required.

One person may hold multiple roles in a small team, but the incident commander must not also be the only person changing production.

## First 15 minutes

1. Declare severity and open an incident channel/log.
2. Preserve evidence: logs, request IDs, deployment IDs, database snapshots, relevant audit rows.
3. Do not delete or rotate evidence until containment requires it; if rotation is required, record what was rotated and when.
4. Identify affected tenants, routes, credentials and time window.
5. Contain:
   - revoke sessions/API keys;
   - disable a compromised integration;
   - block the source or target at the edge;
   - take a failing component out of rotation;
   - roll back a bad release if that is safer than patching forward.
6. Confirm whether customer data, payment state, signing keys or tenant isolation are affected.

## Investigation

- Establish the earliest and latest known impact time.
- Use request IDs, auth events, webhook delivery records and database timestamps.
- Determine whether the cause is code, configuration, credential, dependency or provider.
- Check for persistence: new users, API keys, webhooks, admin role changes, OAuth clients, CI tokens.
- Check egress logs for metadata/private-network access.
- Check payment entitlement changes against provider events.
- Record every command and decision in the timeline.

## Containment playbook

| Scenario | Immediate actions |
| --- | --- |
| Leaked JWT/API key | Revoke key/session, rotate signing secret if needed, review access, force re-auth |
| Forged payment webhook | Disable payment adapter, rotate webhook secret, reconcile provider events, revert entitlements |
| Webhook SSRF | Disable affected webhooks, block target, rotate encryption key if exposed, review delivery logs |
| Cross-tenant exposure | Preserve DB evidence, restrict affected routes, identify tenants, notify per policy |
| Compromised database credential | Rotate credential, restrict network access, review grants and logs, restore from known-good if tampered |
| Compromised dependency/CI | Freeze deploys, rotate CI tokens, rebuild from clean commit, verify artifacts |
| Secret in repository | Rotate at origin first, then remove from history per owner policy; never reprint the value |

## Recovery

1. Deploy the fix through the normal review path, or an approved emergency path.
2. Run the full validation suite plus targeted incident regression tests.
3. Verify readiness, auth, tenant isolation, webhook delivery and payment handling.
4. Restore data only from a verified backup if integrity is in doubt.
5. Monitor for recurrence through at least one full traffic cycle.
6. Re-enable disabled integrations gradually.

## Communication

- Internal updates at a fixed cadence until contained.
- Customer notification only after facts are verified; do not speculate.
- Include what happened, affected scope, actions taken, customer actions, and next update time.
- Legal/regulatory notification requirements depend on jurisdiction and contract; involve counsel.

## Post-incident

Within five business days:

- Complete a blameless retrospective.
- Record root cause, detection gap, containment time and impact.
- Add regression tests for the exact failure.
- Update threat model, inventory, configuration docs and runbooks.
- Assign owners and due dates for corrective actions.
- Verify the corrective action in a drill or test.

## Evidence checklist

- Incident ID and severity.
- Start/end timestamps in UTC.
- Affected routes, tenants, credentials and data classes.
- Request IDs and log excerpts with secrets redacted.
- Deployment/commit identifiers.
- Rotation record.
- Customer/regulator notification record.
- Corrective actions and verification evidence.
