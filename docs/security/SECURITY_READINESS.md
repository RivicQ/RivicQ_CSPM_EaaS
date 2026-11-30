# Security Readiness

Date: 2026-11-30  
Branch: `security/rivicq-19-point-hardening`  
Baseline: `869acba`

## Official position

`PARTIALLY IMPLEMENTED — controlled pilot ready for static cryptographic inventory; production Enterprise remains BLOCKED BY EXTERNAL CONFIGURATION.`

Control mappings are not certifications. This document is not a production security attestation.

## Gate summary

| Gate | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| G1 Build/test | Go build, tests, vet, formatting pass | PASS | `go build ./...`, `go test ./...`, `go vet ./...`, `gofmt` |
| G2 Authentication | Strong signing secret, password policy, session state re-check | PASS | `internal/authn/*`, tests |
| G3 Authorization | Deny-by-default gate, route permissions, role model | PASS | `internal/authn/enforce.go`, `internal/auth/*` |
| G4 Tenant application isolation | Tenant predicates and fail-closed mutation helpers | PASS with caveat | Source-level tests; no live DB |
| G5 Tenant database isolation (RLS) | Database-enforced policies with per-request tenant context | BLOCKED | Architecture does not set `app.tenant_id`; app uses table-owner access |
| G6 Webhook security | SSRF protection, redirect denial, bounded reads, strong/encrypted secrets | PASS | `internal/api/enterprise/webhooks.go`, hardening tests |
| G7 Payment security | Fail-closed webhook verification and bounded payload | PASS | `internal/platform/payments.go`, platform test |
| G8 Token handling | No query tokens outside SSE | PASS | `internal/authn/query_token.go`, test |
| G9 Request bounds | Global body cap with explicit upload exemptions | PASS | `internal/middleware/bodylimit.go`, test |
| G10 Browser/API headers | Strict API CSP and standard headers | PASS | `internal/middleware/security.go`, test |
| G11 Database transport | Production TLS mode required | PASS | `internal/database/database.go`, ssl test |
| G12 Dependency security | No unresolved high/critical advisories | FAIL | 32 high and 3 critical npm findings previously recorded |
| G13 Secret hygiene | Historical findings triaged; exposed PAT rotated | FAIL | 759 prior redacted gitleaks matches; PAT rotation outstanding |
| G14 Static scanner triage | gosec findings dispositioned | PARTIAL | 80 prior findings, mostly fixtures/false positives |
| G15 Live multi-tenant test | Cross-tenant read/write tests on real PostgreSQL | BLOCKED | No disposable DB in this work |
| G16 Backup/restore | Restore drill with measured RTO/RPO | BLOCKED | No live restore performed |
| G17 Incident response | Runbook and drill | PARTIAL | Runbook written; drill not performed |
| G18 Provider integration | OIDC/SSO/cloud/HSM/quantum/payment/email verified | BLOCKED | Credentials and providers not configured |
| G19 Release controls | CI security gates and SBOM/signing | PARTIAL | Workflows exist; not all gates enforced |
| G20 Product validation date | Founder/product validation target tracked honestly | OVERDUE | `2026-11-24` has passed; re-baseline required |

## What can be supported now

- Static cryptographic inventory demo on GitHub Pages.
- Controlled pilot use that does not depend on database-enforced RLS or unconfigured providers.
- Internal review of the hardening branch.
- Source-level and in-memory security regression testing.

## What is blocked

1. **Production Enterprise** — external configuration is incomplete.
2. **Database-enforced tenant isolation** — RLS is not implemented. Do not describe the system as RLS-protected.
3. **Hosted multi-tenant production** — no live cross-tenant validation or restore drill.
4. **Live payments** — provider and webhook secret not configured.
5. **Live SSO/OAuth/cloud/HSM/quantum** — providers not verified.
6. **Dependency sign-off** — npm high/critical findings unresolved.
7. **Secret sign-off** — historical findings and exposed PAT outstanding.
8. **Operational sign-off** — no backup restore or incident drill evidence.

## Required before production

1. Rotate the exposed GitHub PAT and triage historical secret findings.
2. Resolve npm high/critical advisories or obtain written risk acceptance.
3. Re-run `govulncheck`, gosec and gitleaks on the release commit.
4. Provision disposable PostgreSQL and complete live tenant-isolation tests.
5. Decide the RLS path:
   - implement per-request tenant context plus `FORCE ROW LEVEL SECURITY`, or
   - document and approve an alternative database isolation design.
6. Run a backup/restore drill and record actual RTO/RPO.
7. Run an incident-response tabletop or live drill.
8. Configure and verify production secrets, TLS, CORS, trusted proxies and providers.
9. Re-baseline the overdue product validation date.
10. Require CI security gates for the release branch.

## Honest status language

Use:

> RivicQ is partially implemented. The static cryptographic inventory demo and a controlled pilot are supportable. Production Enterprise and hosted EaaS remain blocked by external configuration, unresolved dependency advisories, and unverified operational controls.

Do not use:

- “Production ready.”
- “RLS-enforced multi-tenant.”
- “Enterprise SSO complete.”
- “All vulnerabilities remediated.”
- “Certified compliant.”

## Sign-off

Security review completed for this branch at source and test level. Production security approval is withheld. The system owner must approve every residual high-severity item or close it before launch.
