# Codebase restructure

Date: 2026-12-31
Base: `ba8be73`

This pass focused on the concrete restructuring needed to make the public site and console consistent, keep static and live modes separate, and make release verification reproducible. It did not perform a wholesale directory migration of Go packages or rename product surfaces; those boundaries were already established and remain intact.

## 1. What was consolidated

| Change | Before | After |
|---|---|---|
| SPA direct-entry routes | `build-pages.sh` and `verify-pages-build.sh` each held short, divergent hardcoded route lists. | `scripts/spa-routes.txt` is the single manifest (73 routes). Both scripts loop over it, and the verifier checks each generated entry against the root `index.html`. |
| Public/auth chrome | Auth pages duplicated logos, footer markup, and wrapper layout; some pages lacked back navigation/footer. | Shared `AuthChrome` owns the mode-aware logo, optional header extra, back link, and `SiteFooter`; `AuthPage`, `DemoWelcome`, `EditionSwitcher`, and `OAuthCallback` use the common pattern. |
| Edition probing | `getEditionFromBackend` always probed localhost dev ports, even in production/static builds. | Pure configured-backend discovery plus explicit local-only development probes; tests added in `web/src/config/editions.test.ts`. |
| Demo/offline API queries | Global and page-level queries fired on static demo sessions, causing 404 network noise. | `backendReachable && !isDemo` is the shared gate; workspace context returns local demo context; global Layout queries and all affected page queries are disabled offline. |
| Semantic page headings | Gate screens and dashboard used div/heading styles without an `h1`. | Enterprise/role gates, dashboard hero, and OAuth states render a semantic `h1`. |
| Release workflow | Manual-only Pages workflow; Snyk workflow blocked or failed on lower-severity/monitor outcomes. | Pages workflow builds, verifies, and deploys on push to `main` or manual dispatch; Snyk thresholds/monitors are explicit and action versions updated. |

## 2. New and changed files

### Build and CI

- `scripts/spa-routes.txt` — canonical list of static SPA routes.
- `scripts/build-pages.sh` — copies `index.html` into every manifest route directory; retains the standard `404.html` fallback.
- `scripts/verify-pages-build.sh` — validates manifest route entries, counts them, and retains all existing content/secret checks.
- `.github/workflows/pages.yml` — push/`workflow_dispatch`, action updates, optional env forwarding.
- `.github/workflows/snyk-security.yml` — updated actions, high-severity thresholds, best-effort monitor steps.

### Web application

- `web/src/config/editions.ts` — removes production static localhost probing.
- `web/src/config/editions.test.ts` — new tests for configured/local/production edition resolution.
- `web/src/components/brand/AuthChrome.tsx` — shared auth chrome.
- `web/src/pages/AuthPage.tsx`, `DemoWelcome.tsx`, `EditionSwitcher.tsx`, `OAuthCallback.tsx` — shared chrome/heading fixes.
- `web/src/components/RequireEnterprise.tsx`, `RequireRole.tsx`, `components/dashboard/InboxHero.tsx` — semantic `h1`.
- `web/src/hooks/useWorkspaceContext.ts`, `layouts/Layout.tsx` — demo/offline query gating and local workspace context.
- `web/src/pages/Dashboard.tsx`, `Assets.tsx`, `Scanner.tsx`, `CSPM.tsx`, `Analytics.tsx`, `DevSecOpsTools.tsx`, `RivicQEcosystem.tsx`, `BomIntelligence.tsx`, `ApiSecurity.tsx`, `GovernanceHub.tsx`, `MigrationHub.tsx` — live-query gating with local fallback behavior preserved.
- `web/src/pages/Home.tsx` — architecture anchor corrected from `#maps` to the actual `#architecture` section id.

### Documentation and evidence

- `docs/engineering/` — new audit, architecture, restructure, status, route, security, test, deployment, release, and final report documents.
- `docs/engineering/website-redesign/DELIVERY_REPORT.md` — refreshed from the earlier base-commit report.
- `docs/engineering/website-redesign/after-*.jpg` — refreshed after screenshots plus dark/light pairs for contact, maps, product/CSPM, and request-demo.
- Root status/changelog/limitations docs — updated to match current evidence.

## 3. Code removed or reduced

- Removed duplicated hardcoded route enumeration from shell scripts.
- Removed duplicate auth-page logos/footer/wrapper markup by routing through `AuthChrome`.
- Removed unconditional production localhost edition probes.
- Removed client-demo global/page network requests that could not succeed against a static host.
- Removed generated `web/coverage/` from the deliverable before commit.

## 4. Conventions for future changes

1. **New static route:** add the path (without leading/trailing slash) to `scripts/spa-routes.txt`, then run the composite build and verifier. Dynamic IDs such as `/assets/:id` or unknown module ids should not be added unless they are finite known pages.
2. **New public/auth page:** use `PublicShell` or `AuthChrome`; include `SiteFooter` and one semantic `h1`. Add links to the shared header/footer only when the destination is real.
3. **New live API query:** use React Query and gate it with `backendReachable && !isDemo` when local demo fallback data exists. Never claim demo values are live.
4. **New static demo surface:** use the in-browser adapter/data helpers and label sample data; do not leave unhandled API calls to 404 on Pages.
5. **New document consumed by the Pages site:** update `docs/read.html` allow-list, `docs/index.html`, `scripts/build-pages.sh` copy rules, and `scripts/verify-pages-build.sh` checks as needed.

## 5. Remaining structural debt

- `web/src/services/api.ts` remains a large service registry; splitting by domain would reduce merge conflicts but was not necessary for this pass.
- Several console pages still use local `useEffect` fetches or page-local query keys; the demo gating is explicit per page, not yet abstracted into a single hook.
- Server-side connectors, billing, and EaaS persistence have their own documented boundaries and were not reorganized here.
- `gosec` findings and authenticated hosted security reports need continued triage.
