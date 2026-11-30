# Backup and Recovery

Date: 2026-11-30  
Status: runbook prepared; no live backup/restore drill has been executed in this work.

## Assets to protect

| Asset | Storage | Backup need |
| --- | --- | --- |
| Tenant, user, role, session, API-key data | PostgreSQL | Encrypted logical/physical backups plus PITR |
| Inventory, findings, scans, reports, compliance data | PostgreSQL | Same as above |
| Audit events | PostgreSQL and future external sink | Retention and tamper-evident copy |
| Webhook configuration and encrypted secrets | PostgreSQL | Included; encryption key backed up separately |
| Auth signing secret | Secret manager | Escrowed backup with access control |
| Webhook encryption key | Secret manager | Escrowed backup; required to decrypt webhook secrets |
| Provider credentials/license | Secret manager | Rotation/escrow policy |
| EaaS sandbox state (`EAAS_DATA_FILE`) | Local JSON file | Snapshot if used beyond demo |
| Deployment config/manifests | Git | Git history plus release artifacts |

Do not store backup encryption keys beside the backups.

## Targets

These are proposed targets, not measured results:

- **RPO:** 15 minutes for production PostgreSQL using continuous archiving/WAL; if only daily snapshots are available, state the real RPO as 24 hours.
- **RTO:** 4 hours for a controlled pilot; document the real measured time after a drill.
- **Retention:** align with contract, legal and audit obligations; keep at least one immutable copy.

## PostgreSQL backup procedure

1. Use the managed provider’s encrypted automated backups and point-in-time recovery where available.
2. If self-managed, take a base backup and continuously archive WAL to encrypted object storage.
3. Encrypt backups with a key managed outside the database host.
4. Restrict restore access to named operators with MFA.
5. Record the backup ID, time range, size, checksum and encryption key version.
6. Verify backup job success and alert on failure.
7. Never use production backups in development without masking/tenant approval.

## Restore procedure

1. Declare the restore scope and target environment.
2. Freeze writes to the affected system.
3. Provision an isolated PostgreSQL instance.
4. Restore the chosen base backup and replay WAL to the target time.
5. Validate:
   - schema migration version;
   - tenant counts and key row counts;
   - auth bootstrap state;
   - webhook encryption key decryptability;
   - audit log continuity;
   - cross-tenant read/write isolation with test identities.
6. Run the application against the restored database in a staging environment.
7. Obtain owner approval before switching production traffic.
8. Re-enable traffic gradually and monitor errors, auth failures and readiness.
9. Record actual RTO/RPO and any data loss window.

## Configuration and secret recovery

- Restore the auth signing secret before starting the API; otherwise all sessions are invalid.
- Restore the webhook encryption key before webhook delivery; encrypted secrets cannot be read without it.
- Recreate provider credentials if compromise is suspected rather than restoring a compromised copy.
- Keep the license material and edition configuration with the deployment record.

## EaaS data file

If `EAAS_DATA_FILE` is used outside a throwaway sandbox:

- snapshot the file on a schedule;
- encrypt the snapshot;
- test restore into a separate instance;
- treat it as customer data if it contains registrations or keys.

## Drill requirements

Before production:

1. Restore into an isolated environment from a real backup.
2. Run migrations and the application test suite against the restored data.
3. Verify tenant isolation with two test tenants.
4. Measure restore time and data-loss window.
5. Document the result and update this file.
6. Repeat on a fixed cadence and after major schema changes.

## Failure modes to test

- Missing webhook encryption key after restore.
- Expired/rotated auth signing secret.
- Partial WAL replay.
- Migration version mismatch.
- Corrupt or truncated backup.
- Backup storage unavailable.
- Restore credential compromise.

## Evidence to retain

- Backup job logs and checksums.
- Restore timeline in UTC.
- Validation query results.
- Actual RTO/RPO.
- Approvals and operator names.
- Follow-up actions.
