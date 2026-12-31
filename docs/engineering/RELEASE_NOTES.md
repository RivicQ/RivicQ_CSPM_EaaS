# Release notes — engineering cleanup and website/console hardening

Date: 2026-12-31
Branch: `feat/cspm-1-0-integrations`
Base: `ba8be73`

This is an unreleased engineering batch on the feature branch, not a claim of a versioned production release. No backend database migrations or new paid features are included.

## Highlights

### Website, console, and static demo

- **All known SPA deep links now have direct static entries.** `scripts/spa-routes.txt` centralizes 73 routes: public/auth pages, console/enterprise pages, and every known security module id. `scripts/build-pages.sh` and `scripts/verify-pages-build.sh` both consume it; composite verification now passes **210 checks**.
- **Static demo console is network-clean.** React Query calls in the console shell, workspace-context hook, dashboard, assets, scanner, CSPM, analytics, tools, ecosystem, BOM, API security, governance, and migration pages no longer fire when `isDemo || !backendReachable`. Demo context and CBOM scan behavior stay local and labelled. Browser sweep over 34 console routes reports **0 errors / 0 bad API responses**.
- **Edition probing fixed for production.** Production/static builds no longer probe `localhost:8080`/`:9090`; local development probing remains. Added `web/src/config/editions.test.ts`.
- **Consistent auth/public chrome.** `AuthChrome` now owns the mode-aware logo, optional header content, back link, and footer; `AuthPage`, `DemoWelcome`, `EditionSwitcher`, and `OAuthCallback` follow the same pattern. OAuth callback states now expose an `h1`.
- **Semantic headings on gates and dashboard.** Enterprise/role gates, dashboard inbox hero, and OAuth states now render a single semantic `h1`; public/auth/console browser checks have no remaining heading failures on valid static routes.
- **Homepage link repair.** Stale `#maps` homepage anchor replaced by the real `#architecture` section id.

### CI/CD

- `.github/workflows/pages.yml` now supports push to `main` plus `workflow_dispatch`, validates the composite site before deploy, updates action versions, and forwards optional `REACT_APP_EAAS_API_URL` (plus existing optional values). It still publishes only from the verified build.
- `.github/workflows/snyk-security.yml` updates action versions, applies high-severity thresholds to blocking Snyk tests, and makes dependency/container monitor steps warning-only if monitor upload does not complete. Review hosted findings with credentials before claiming a clean Snyk posture.

### Documentation and evidence

- Added all ten required engineering deliverables under `docs/engineering/`.
- Refreshed the existing website redesign delivery report with current base, changes, validation, and screenshots.
- Refreshed/added before-after evidence: after screenshots for homepage desktop/mobile, pricing, beta, maps, animation, plus dark/light pairs for contact, maps, product/CSPM, and request-demo.
- Updated `CHANGELOG.md`, `docs/IMPLEMENTATION_STATUS.md`, `docs/PRODUCT_STATUS.md`, and `docs/KNOWN_LIMITATIONS.md` where they describe Pages routes, demo behavior, and current verification.

## Verification summary

- Go: `go build ./...`, `go vet ./...`, `go test ./...` (35 tested packages), `golangci-lint run ./...` (0), `govulncheck ./...` (no vulnerabilities); integration tests 14 pass / 1 skip with local disposable PostgreSQL.
- Web: `npm run type-check`, `npm run lint` (0 errors, 1 pre-existing warning), Jest **27 suites / 79 tests**, Vite build.
- Composite: build + **210 verification checks**.
- Browser: 35-route public/static sweep 0 errors; 52-route unauthenticated app sweep (dynamic asset 404 fallback expected); 34-route demo console sweep 0 errors; responsive 18/18 at 390/768/1440 px.
- Live: source `f0dd783` pushed and deployed to `gh-pages` `284a719`; after GitHub Pages propagation, the live site reproduced the same 35/52/34/18 sweep results (0 errors, 0 bad demo API responses).
- Security: npm audits 0 vulnerabilities in all observed JS projects; local gosec remains open with 75 findings for triage; hosted Snyk results unverified.

## Upgrade and operator notes

- Rebuild and redeploy static Pages after pulling; do not assume the previously deployed `gh-pages` artifact changed just because source changed.
- Add any new deep-link route to `scripts/spa-routes.txt` only if it is a finite known path. Arbitrary asset/module ids still use the `404.html` fallback.
- Configure optional beta/intake/Stripe/API values as repository variables/secrets as described in `DEPLOYMENT_GUIDE.md`; static Pages intentionally falls back to demo/mailto behavior without a backend.
- Dynamic asset/module urls remain a known malformed/unknown-id 404 fallback, not a live API route.
- Snyk workflow edits require an authenticated run to validate hosted results; gosec findings require owner triage.

## Known limitations unchanged

- Static Pages has no API/database and cannot run server-side billing, auth, connectors, or enterprise entitlements.
- Stripe remains a hosted payment link plus a server billing stub; entitlement activation is not automated in this repo.
- EaaS remains a separate standalone surface with a sandbox JSON store; no hosted EaaS or Postgres repository is delivered here.
- Live customer cloud connectors, SSO/SAML handshake, and hosted console auth flows require deployment credentials and environments not available in this pass.
