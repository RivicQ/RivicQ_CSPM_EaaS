# Final engineering report

Date: 2026-12-31
Repository: `RivicQ/RivicQ_CSPM_EaaS`
Branch: `feat/cspm-1-0-integrations`
Starting commit: `ba8be73` (synced from `origin/main`)
Live site: <https://rivicq.github.io/RivicQ_CSPM_EaaS/>

Released source commits through `f0dd783`; published `gh-pages` deployment `284a719` (`deploy: gh-pages f0dd783`). A later docs-only verification addendum does not change the Pages artifact. Remote state can be independently checked with `git ls-remote origin refs/heads/feat/cspm-1-0-integrations` and `git ls-remote origin refs/heads/gh-pages`; live results are recorded in section G.

## A. GitHub

- Repository URL: `git@github.com:RivicQ/RivicQ_CSPM_EaaS.git` / <https://github.com/RivicQ/RivicQ_CSPM_EaaS>
- Working branch: `feat/cspm-1-0-integrations`.
- Starting commit: `ba8be73`; the branch was fast-forwarded to match `origin/main` before remediation.
- Workflow: `.github/workflows/pages.yml` now triggers on push to `main` and `workflow_dispatch`, runs composite build + verification, and deploys `web/build` to `gh-pages` only after checks pass.
- Manual release path: `scripts/deploy-gh-pages.sh` (verified publish over SSH or token remote).
- Generated/coverage artifacts are excluded; no credentials or private keys were committed. `web/coverage/` was removed before commit.
- Open PRs and Dependabot updates were not merged automatically; branch changes are intended for review on the feature branch.

## B. Codebase

- Audited Go commands/domain packages/tests, React console/public site, static surfaces, docs, build scripts, and CI workflows.
- Consolidated 73 static SPA route entries into `scripts/spa-routes.txt`; build and verification scripts no longer carry divergent hardcoded lists.
- Fixed production/static edition probing in `web/src/config/editions.ts` and added `editions.test.ts`.
- Disabled live API queries during static/demo sessions in the console shell, workspace-context hook, and affected pages; local labelled demo context replaces failed network calls.
- Unified auth chrome/footer/back navigation through `AuthChrome`; fixed missing semantic `h1`s in OAuth callback, enterprise/role gates, and dashboard hero.
- Corrected homepage anchor from stale `#maps` to `#architecture`.
- Updated Pages and Snyk workflows for safer triggers, current action versions, high-severity blocking thresholds, and non-blocking monitor behavior.
- Remaining debt: 75 gosec findings need triage; `web/src/services/api.ts` remains a large registry; page-level demo gating is explicit rather than abstracted into a shared hook; dynamic asset/unknown module ids remain `404.html` fallback.
- Existing Go tests/integration tests pass locally; full hosted security/workflow results still need authenticated verification.

## C. Website

- Inspected every manifest route and static surface through browser sweeps:
  - **35 public/static routes**: all HTTP 200, 0 console/page/request errors, 0 broken anchors/images.
  - **52 app routes unauthenticated**: 51 HTTP 200 redirecting cleanly to `/login`; dynamic `/assets/demo-asset/` returns the documented 404 fallback and still renders login. No heading failures on valid routes.
  - **34 static demo console routes**: all HTTP 200, 0 errors, 0 bad API responses, one `h1` each.
  - **18 responsive checks** at 390×844, 768×1024, 1440×900 on 6 key public/auth pages: no horizontal overflow, 0 errors.
- Homepage required section order verified in the live local DOM: `home` → `problem` → `platform` → `walkthrough` → `modules` → `showcase` → `cloud`/`enterprise` → `architecture` → `open-source` → `journey` → `pricing` → `beta` → `console` → `get-started` → footer.
- Public/auth consistency improved with shared brand chrome/theme-aware logo, back-to-site navigation, footer, authentic callbacks, and fixed dark/light screenshots.
- Screenshots under `docs/engineering/website-redesign/`: refreshed after-home-desktop/hero, after-home-mobile/hero, after-pricing, after-beta, after-archify-maps, after-animation; added dark/light pairs for contact, maps, product-cspm, and request-demo. Before screenshots preserved.
- Remaining visual boundaries: `/api/` is vendor ReDoc with its own `h1` structure; console layout intentionally has no public footer; arbitrary dynamic ids use HTTP 404 fallback.

## D. Product

- **Working and verified locally:** static public/auth/console routes, composite site build, client demo CBOM scan flow, public pricing/beta/request-demo/contact content, demo console navigation and gated states, existing Go scanner/API/unit behavior covered by passing tests.
- **Partially working / environment-gated:** live console/API and auth need separately deployed Go API + PostgreSQL + credentials; cloud connectors need customer credentials; enterprise workspace features need licensed backend; live beta intake needs `REACT_APP_EAAS_API_URL`; Snyk checks need hosted token.
- **Planned/not delivered:** hosted EaaS production Postgres repository, automatic Stripe entitlement/webhook flow, SSO/SAML handshake, live IBM/HSM cloud connectors, FIPS/CAVP/quantum-hardware claims. These remain documented as not implemented/blocked.
- **API and authentication status:** static Pages is a front door/demo only; no API calls are made from demo/offline sessions after this pass. Auth pages and guards work locally; real sessions still require the deployed backend. No server auth model was weakened.
- **Stripe and beta status:** hosted payment link only; server billing remains `not_configured` stub. Beta form validates and posts only when configured; otherwise email-draft fallback with explicit disclosure.
- Product claims were not upgraded beyond repository evidence; pricing/catalog statements and demo provenance remain explicit.

## E. QA

- Go: `go build ./...`, `go vet ./...`, `go test ./...` pass (35 tested packages + 27 no-test packages); integration package 14 pass / 1 skip / 0 fail against disposable local PostgreSQL; `golangci-lint` 0; `govulncheck` no vulnerabilities.
- Web: type-check pass; ESLint 0 errors / 1 pre-existing `safeUrl.test.ts` warning; Jest **27 suites / 79 tests** pass; Vite build pass.
- Composite build: `scripts/build-pages.sh` + `scripts/verify-pages-build.sh` pass with **210 checks**.
- Browser: public 35 routes, app 52 routes (one expected dynamic 404 fallback), demo console 34 routes, responsive 18 checks — all reported above.
- Security: npm audits 0 vulnerabilities across observed JS projects; composite secret guard passes; **gosec 75 open findings** (46 HIGH, 28 MEDIUM, 1 LOW) require triage; hosted Snyk security results could not be read without authentication and are not claimed clean.
- Baseline improvement: web tests 22/56 → 27/79; composite checks 130 → 210; static demo API 404s → 0.

## F. Remaining work

1. **Snyk hosted verification** — run the updated Snyk workflow with repository credentials, inspect high-severity Code/dependency/IaC/container findings, remediate or document exceptions. Dependency: `SNYK_TOKEN` and GitHub workflow access.
2. **Gosec triage** — review 75 findings and either fix or record owned waivers/rationale. Dependency: owner review of non-crypto random/integer-conversion paths.
3. **Hosted product flows** — exercise live API/login, enterprise entitlements, connectors, beta intake, and Stripe activation in an environment with PostgreSQL, API URL, and provider credentials. Dependency: deployed infrastructure and customer/provider accounts.
4. **Dynamic deep links** — if arbitrary asset or module ids must return HTTP 200 rather than 404 fallback, the host needs rewrite infrastructure or a server-rendered shell; static Pages cannot know unknown ids at build time.

## G. Release verification (completed 2026-12-31)

- **Source push:** `feat/cspm-1-0-integrations` pushed to `git@github.com:RivicQ/RivicQ_CSPM_EaaS.git` at `f0dd783` (commits `16a6aae`, `ae9e7d4`, `eca1637`, `f0dd783` on top of `ba8be73`; a docs-only addendum follows this report update). Targeted Gitleaks scan of the 4-commit range reported no leaks.
- **Published artifact:** `SKIP_BUILD=1 bash scripts/deploy-gh-pages.sh` reused the verified 210-check composite build and published `gh-pages` commit `284a719` (`deploy: gh-pages f0dd783`), confirmed via `git ls-remote origin refs/heads/gh-pages`. GitHub Pages propagation caused the newly added `/modules/`, `/modules/ai-security/`, and `/logout/` entries to return 404 briefly, then 200 on the next check.
- **Live HTTP/Playwright verification:** cache-busted checks against <https://rivicq.github.io/RivicQ_CSPM_EaaS/> reproduced the local result: 35 public/static routes all HTTP 200 with 0 console/page/request errors and 0 broken anchors/images; 52 app routes with 51 HTTP 200 → `/login` and the single expected `/assets/demo-asset/` 404 fallback; 34-route demo console all HTTP 200 with 0 errors, 0 bad API responses, and one `h1` each; responsive 18/18 across 390/768/1440 widths.
- **Coverage of the live check:** the engineering docs under `docs/engineering/` are repository evidence and are not copied into the Pages artifact, so publishing this addendum does not require a new `gh-pages` deployment.

## Verdict

The static website/console cleanup, local QA, documentation, screenshot evidence, release push, `gh-pages` deployment, and live URL verification are complete for the stated scope. Production security clearance and live hosted product flows remain gated on credentials/environments listed above; they are not represented as complete.
