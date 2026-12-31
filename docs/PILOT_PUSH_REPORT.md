# Pilot-readiness push report

Date: **2026-12-07** · Branch: `release/pilot-readiness-2026-12` · Base: `e6bcda1`

This pass closed the remaining in-repo P3/P6/P7 gaps from the pilot-readiness
plan. External prerequisites are listed separately and were not claimed as done.

## Delivered

### P3 — Tenant-scoped workspace provisioning

- `POST /auth/workspace/users/invite` (Admin, `users:manage`) creates a user in
  the caller's tenant and returns a single-use invitation token. It returns
  `delivery: "manual"` because no transactional email provider is configured.
- `POST /auth/accept-invite` (public; the token is the credential) sets the
  invitee's password, verifies the address, clears disabled state, and consumes
  the token. Invitation lifetime is `AUTH_INVITE_TTL` (default 7 days).
- `PATCH /auth/workspace/users/:id` (Admin) changes role and/or disabled state.
  Cross-tenant targets return `404`; admin self-disable and self-demotion are
  refused; disabling revokes existing sessions.
- The deny-by-default route audit and permission map include the new routes.
- SQL persistence is covered by a PostgreSQL integration test, not just the
  in-memory store.

### P6 — Console provisioning and error surface

- `Admin` now lists verification/disabled state, invites users, shows the
  one-time token with an explicit manual-delivery warning, and toggles account
  status/role.
- New `/accept-invite` screen accepts the token and a policy-compliant password.
- Unknown console paths render a real `NotFound` page with recovery links
  instead of redirecting to `/`.

### P7 — Scheduled security workflows

- CodeQL job timeout raised 45 → 120 minutes; the Go autobuild was exceeding the
  old cap while other languages finished.
- DAST defaults to the reachable public Pages URL, preflights it with `curl`,
  no longer uses `|| true`, and fails on ZAP failures (exit ≥ 2) while
  annotating warnings. `DAST_TARGET_URL` can point at a deployed API.
- Snyk Code and IaC no longer swallow findings; SARIF upload runs even when the
  scan fails.

### Documentation

- `CHANGELOG.md`, `PILOT_READINESS.md`, `IMPLEMENTATION_STATUS.md`,
  `KNOWN_LIMITATIONS.md`, `CAPABILITIES.yaml`, and
  `BETA_ACCEPTANCE_CHECKLIST.md` now describe the invite lifecycle and the
  honest workflow behavior.

## Verification actually run

| Check | Result |
|---|---|
| `gofmt -l internal/authn internal/auth internal/server tests/integration` | clean |
| `go test -count=1 ./...` | pass (all packages) |
| `go test -tags enterprise -count=1 -short ./...` | pass |
| `go vet ./...` and `go vet -tags enterprise ./...` | clean |
| `RIVICQ_TEST_DATABASE_URL=postgres://localhost:5432/rivicq_audit?sslmode=disable go test -tags integration -count=1 ./tests/integration` | pass (`ok`, 9.1s) |
| Focused `TestWorkspaceInviteLifecyclePersistsInSQLStore` | pass |
| `npm --prefix web run type-check` | pass |
| `npm --prefix web run lint` | pass |
| `CI=true npm --prefix web test -- --watchAll=false --runInBand` | 20 suites / 50 tests pass |
| `make build-pages` (includes Pages verification) | pass, 130 checks |
| `gitleaks detect --no-git --redact` | no leaks |
| `git diff --check` | clean |

## Not verified / still external

- The edited workflows have not run on GitHub Actions yet; until the next
  scheduled run they are changes, not hosted-run evidence.
- Docker daemon was not running, so image builds and the ZAP container were not
  executed locally.
- Playwright is not a dependency, so no browser screenshot or responsive UI
  audit was run. The React unit suite and type-check/lint are the UI evidence.
- No hosted API, transactional email, enterprise IdP, cloud credentials, or
  EaaS production Postgres was available. Pilot customer scope and interviews
  remain operator work.
- `gh` is not installed, so no PR was opened from this machine.

## Open next steps

1. Run the branch workflows (CodeQL, DAST, Snyk) and confirm the hosted results.
2. Add a transactional email provider so invitation tokens are delivered instead
   of manually relayed.
3. Expose tenant creation to operators (currently out-of-band) and add a browser
   E2E test for invite → accept → login → disable.
4. Deploy a hosted API and point `DAST_TARGET_URL` at it for meaningful DAST
   coverage of authenticated surfaces.

PR: https://github.com/RivicQ/RivicQ_CSPM_EaaS/pull/new/release/pilot-readiness-2026-12
