# Implementation status

Date: 2026-12-31
Branch: `feat/cspm-1-0-integrations` (based on `ba8be73`)

This engineering status is scoped to what was verified in the final cleanup/release pass. It does not upgrade product claims beyond the evidence in the repository. Root product status remains in [../IMPLEMENTATION_STATUS.md](../IMPLEMENTATION_STATUS.md), [../PRODUCT_STATUS.md](../PRODUCT_STATUS.md), and [../KNOWN_LIMITATIONS.md](../KNOWN_LIMITATIONS.md).

## Status vocabulary

- **VERIFIED** — implemented and exercised locally in this pass or by an existing passing automated test.
- **LIMITED** — works within a stated boundary (static/demo/local/sandbox) but is not production-complete.
- **BLOCKED** — needs credentials, infrastructure, or an operator action.
- **NOT IMPLEMENTED** — do not claim.

## Capability matrix

| Area | Status | Evidence | Limits / next step |
|---|---|---|---|
| Public website and docs surfaces | **VERIFIED** | 35-route public/static Playwright sweep: all HTTP 200, 0 console/page/request errors, 0 broken anchors/images. Responsive checks at 390, 768, 1440 px on six key pages: no horizontal overflow, 0 errors. | Vendor ReDoc at `/api/` has multiple native `h1`s; raw markdown at `/docs/PRODUCT_STATUS.md` has no `h1`. These are expected non-app documents. |
| GitHub Pages composite build | **VERIFIED** | `bash scripts/build-pages.sh` and `bash scripts/verify-pages-build.sh`: **210 checks passed**. | Still requires rebuild/redeploy after every content change. |
| Static SPA deep links | **VERIFIED** | `scripts/spa-routes.txt` lists 73 routes; all 73 generated entries are byte-identical to root `index.html`; authenticated routes redirect to `/login` when signed out. | Truly dynamic ids (`/assets/:id`, unknown module ids, unknown paths) use `404.html` fallback and keep HTTP 404. Known module ids are pre-rendered. |
| Static demo console | **VERIFIED (LIMITED: synthetic data)** | 34-route demo Playwright sweep (including known module page): 0 console/page/request errors, 0 failed API responses, exactly one `h1` per route. Global and page-level live queries are disabled offline. | Data is labeled synthetic/demo; scans run through the in-browser scan adapter. No customer data or real backend calls. |
| Authenticated live console/API | **LIMITED / not exercised against a deployed host** | Go unit/integration tests pass; client route guards and login redirect verified in browser. | Requires deployed API + PostgreSQL + credentials. Hosted console behavior was not claimed from static checks. |
| Auth/session UI | **VERIFIED (static UI) / LIMITED (hosted provider)** | Public/auth Playwright routes return 200, auth tests pass, OAuth callback headings fixed, shared chrome/footer present. | Live OAuth/Supabase/API login flows were not exercised without hosted credentials. |
| Enterprise and role gates | **VERIFIED (UI gates)** | Community demo shows locked enterprise/role states with a semantic `h1` on gated routes; backend boundary tests pass. | Server-side entitlements and live enterprise workspaces were not exercised in this pass. |
| Scanner, CBOM/SBOM, CLI, policy engine | **VERIFIED (existing suites)** | `go test ./...` passes all tested packages; `cmd/rivicq` package passes; integration package passes against local PostgreSQL (14 pass, 1 skip requiring running servers). | Live cloud connectors and external scanner binaries remain environment-dependent. |
| Pricing / Stripe | **LIMITED** | `/pricing` and homepage render catalog prices and hosted payment-link disclosures; browser sweep 0 errors. Server billing remains `not_configured` stub. | No server-side Stripe adapter/webhook entitlement activation; payment confirmation is manual. |
| Beta intake | **LIMITED** | `/beta` static form uses validated email-draft fallback unless `REACT_APP_EAAS_API_URL` is configured; existing component tests pass. | No hosted EaaS API is deployed by this repository's Pages workflow; beta review is manual. |
| Deployment workflow | **VERIFIED locally; live step pending at release** | `.github/workflows/pages.yml` builds → verifies → deploys on `main` push/manual dispatch; YAML parses. `deploy-gh-pages.sh` publishes from a worktree and verifies first. | Actual `gh-pages` publication and live HTTP/Playwright checks are recorded in the release delivery report/final response after deployment. |
| Engineering docs and screenshots | **VERIFIED** | Ten engineering deliverables present; website delivery report refreshed; before/after and dark/light screenshots captured from current build. | Keep in sync on future UI changes. |
| Snyk hosted checks | **BLOCKED (verification)** | Workflow updated to high-severity blocking tests and best-effort monitors; `govulncheck`/npm audit pass locally. | Hosted run logs and GitHub security APIs require authentication; high-severity outcome remains unverified. |
| Static analysis (gosec) | **OPEN** | 75 findings: 46 HIGH, 28 MEDIUM, 1 LOW, predominantly non-crypto random use and integer conversions. | Owner triage/waivers or fixes required; not silently waived. |

## Release boundary

- No Go database migrations were added in this pass.
- No new backend API routes, billing adapters, or customer connectors were claimed.
- GitHub Pages remains a static front door; production API, EaaS, connectors, and payment activation remain separately deployed/configured concerns.
