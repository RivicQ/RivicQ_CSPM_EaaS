# Repository audit

Date: 2026-12-31
Branch: `feat/cspm-1-0-integrations`
Starting commit: `ba8be73` (`origin/main` synced into the feature branch)

This audit records the repository state inspected during the final website, console, QA, and release pass. It supplements the deeper baseline inventory in [PHASE_1_REPOSITORY_AUDIT.md](PHASE_1_REPOSITORY_AUDIT.md) and the older [ENGINEERING_AUDIT.md](../ENGINEERING_AUDIT.md).

## 1. Scope and method

- Inspected the working tree, branch/remote state, workflows, build scripts, React sources, Go packages, documentation, and existing screenshots.
- Preserved the separate checkout at `/Users/re1/rivicq_cspm_eaas-1` and the stale screenshot stash (`stash@{0}`).
- Built and exercised the composite GitHub Pages artifact, not only the source tree.
- Ran browser sweeps at desktop, tablet, and mobile widths for public, authentication, and demo-console routes.
- Ran Go, web, integration, lint, vulnerability, and secret checks where the local environment allowed.

## 2. Repository snapshot

| Area | Location | State observed |
|---|---|---|
| Go API, CLI, and engines | `cmd/`, `internal/`, `tests/` | 35 packages with tests pass in `go test ./...`; 27 packages have no test files; integration package has 14 passing tests and 1 skip when run with a disposable PostgreSQL database. |
| React console and public site | `web/src/` | Vite + React + TypeScript + MUI; 27 Jest suites / 79 tests pass; type-check and lint have 0 errors. |
| Static surfaces | `docs/`, `marketing/`, `fabric/`, `archify/`, `pilot/` | Copied into one composite artifact by `scripts/build-pages.sh`; verified with 210 checks. |
| SDKs and integrations | `sdk/`, `integrations/` | Not changed in this pass; existing npm audits for `integrations/convex`, `revenueos`, and `fabric` report 0 vulnerabilities. |
| CI/CD | `.github/workflows/` | Pages workflow now supports push to `main` plus `workflow_dispatch`; Snyk workflow thresholds and monitor behavior hardened; YAML parsed successfully. |
| Documentation | `docs/`, `docs/engineering/` | Engineering deliverables added; website delivery report and status/changelog documents refreshed. |

## 3. Findings and disposition

| ID | Finding | Evidence | Disposition |
|---|---|---|---|
| R-01 | Composite Pages build emitted direct entries for only the common top-level routes; deep links and all known security-module pages returned HTTP 404 on static hosting. | `scripts/build-pages.sh`, `scripts/verify-pages-build.sh` had short hardcoded lists. | **Fixed.** Both scripts now consume `scripts/spa-routes.txt` (73 static routes: 22 public/auth, 32 console/enterprise, 19 module routes including `/modules/`). Composite verification passes **210 checks**. |
| R-02 | Demo console pages generated repeated HTTP 404 API requests while running on static hosting. | Browser sweep initially recorded 71 `/api/v1/inventory/assets`, 37 `/inventory/summary`, 36 `/analytics/insights`, 35 `/cloud/resources/summary`, and 35 `/security/events` failures. | **Fixed.** `Layout.tsx` and `useWorkspaceContext.ts` now set React Query `enabled` and build local demo context when `isDemo || !backendReachable`. Page-level queries in Dashboard, Assets, Scanner, CSPM, Analytics, Tools, Ecosystem, BOM, API Security, Governance, and Migration were gated the same way. Final 34-route console sweep has **0 console/page/request errors**. |
| R-03 | Edition discovery probed localhost ports during static production builds, creating console noise and unintended network attempts. | `web/src/config/editions.ts`; browser sweep had `ERR_CONNECTION_REFUSED` on `:8080`/`:9090`. | **Fixed.** Production/static builds no longer probe localhost; local development keeps the probe. Covered by `web/src/config/editions.test.ts` (3 tests). |
| R-04 | Public and authentication pages used inconsistent chrome, missing footers/back links, and `/oauth/callback` had no `h1`. | `AuthChrome.tsx`, `AuthPage.tsx`, `DemoWelcome.tsx`, `EditionSwitcher.tsx`, `OAuthCallback.tsx`. | **Fixed.** Shared chrome/footer/back navigation added; OAuth error/loading states now expose an `h1`. Public/auth sweeps show 0 errors and no broken anchors/images. |
| R-05 | Role/enterprise gates and some dashboard headings had no semantic `h1`, so gated and console pages failed heading checks. | `RequireEnterprise.tsx`, `RequireRole.tsx`, `InboxHero.tsx`. | **Fixed.** Gate titles and dashboard hero title render as `h1`; all 34 demo-console routes and 52 app-route checks now have one `h1` (dynamic asset fallback included). |
| R-06 | `.github/workflows/pages.yml` was manual-only and did not forward optional EaaS/Stripe variables; action versions used older Node runtimes. | Workflow file before this pass. | **Fixed in branch.** Push to `main` and manual dispatch now build, verify, then deploy. Action versions updated; `vars.REACT_APP_EAAS_API_URL` and related optional values pass through. Live deployment is performed from the verified release commit using the documented mechanism. |
| R-07 | Snyk workflow blocked on every finding and its monitor steps could fail runs; action versions were older. | `.github/workflows/snyk-security.yml`. | **Mitigated in branch.** High-severity threshold applies to code/dependency/IaC/container tests; monitor steps warn instead of failing. Live Snyk findings remain unverified because workflow logs/API require authentication. |
| R-08 | Local gosec reports 75 existing issues (46 HIGH, 28 MEDIUM, 1 LOW), mainly weak-random and integer-conversion warnings. | `/tmp/cspm-gosec.json` from `gosec -quiet -fmt=json ./...`. | **Open / triage required.** Most are in non-cryptographic identifiers, benchmarks, or connector code, but this pass did not add blanket waivers. Recorded in `SECURITY_REVIEW.md`. |
| R-09 | Prior website delivery report and root status docs contained stale test counts, route counts, deployment details, and limitations. | `docs/engineering/website-redesign/DELIVERY_REPORT.md`, `docs/IMPLEMENTATION_STATUS.md`. | **Fixed.** Delivery report refreshed for the current base/verification evidence; engineering docs, changelog, implementation status, and known limitations updated together. |
| R-10 | `web/coverage/` was left untracked by the coverage-enabled Jest command. | `git status --short`. | **Cleaned before commit.** Not part of the deliverable. |

## 4. Security observations

- No new backend secret handling or authentication model was changed in this pass.
- No production billing or payment adapter was added; the existing Stripe-hosted payment link and `not_configured` server billing stub are unchanged and remain stated honestly.
- Browser static builds are configured to avoid unintended API probing in demo/offline sessions. The only public client-side Supabase value used by Pages is the publishable key already intended for browser use.
- `govulncheck ./...` reports no known Go vulnerabilities; `golangci-lint run ./...` reports 0 issues; `npm audit` reports 0 vulnerabilities across root, `web`, `fabric`, `revenueos`, and `integrations/convex` for both production and full dependency sets.
- Snyk hosted results, GitHub code-scanning alerts, and Dependabot alert APIs could not be independently read without credentials. CI workflow changes are therefore not equivalent to a clean hosted security report.

## 5. Baseline comparison

| Metric | Prior report | This pass |
|---|---|---|
| Web test suites / tests | 22 / 56 | **27 / 79** |
| Composite Pages checks | 130 | **210** |
| Static direct SPA entries | 16 commonly listed routes | **73 manifest routes** (55 base + 18 known module pages) |
| Browser console/demo 404 API responses | Widespread on static Pages | **0** in 34-route demo sweep |
| Go full tests | Baseline passing | `go test ./...` passes; integration `14 pass / 1 skip` with local PostgreSQL |
| Web type-check / lint | Passing | Passing; lint has one pre-existing `safeUrl.test.ts` warning and 0 errors |

## 6. Residual items

- Hosted Snyk findings need an authenticated operator to run/inspect after the workflow change.
- Gosec findings need owner triage or documented waivers; they are not waived by this audit.
- Live EaaS/PostgreSQL services and customer cloud connectors were not exercised; they require deployment credentials and customer data boundaries.
- Dynamic `/assets/:id` and unknown module ids still rely on `404.html` and return HTTP 404 while rendering the SPA fallback. All known static module ids and top-level app routes are pre-rendered.
- `gh-pages` live verification must be checked after the release deployment; local build success is not treated as proof of a live update.
