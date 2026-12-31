# Route verification

Date: 2026-12-31
Base: `ba8be73`
Local test server: static `web/build` served under `http://127.0.0.1:4173/RivicQ_CSPM_EaaS/`
Browser: Playwright Chromium (headless), 1440×900 unless a responsive viewport is stated.

## 1. Static route manifest

`scripts/spa-routes.txt` is the single source of truth for direct-entry pages. It contains **73 routes**:

| Group | Count | Routes |
|---|---:|---|
| Public and auth | 22 | `/pricing/`, `/beta/`, `/request-demo/`, `/contact/`, `/maps/`, `/ibm/`, `/demo/`, `/login/`, `/register/`, `/forgot-password/`, `/reset-password/`, `/accept-invite/`, `/verify-email/`, `/oauth/callback/`, `/switcher/`, `/logout/`, `/product/`, `/product/cspm/`, `/cbom/`, `/pqc/`, `/enterprise/`, `/security/` |
| Console core | 32 | `/dashboard/`, `/assets/`, `/findings/`, `/scanner/`, `/cspm/`, `/analytics/`, `/settings/`, `/admin/`, `/tools/`, `/ecosystem/`, `/infrastructure/`, `/bom/`, `/pipeline/`, `/security/api/`, `/security/ai/`, `/connectors/hsm/`, `/governance/`, `/migration/`, `/crm/`, and 13 `/enterprise/*` pages (`inventory`, `integrations`, `compliance`, `quantum`, `multicloud`, `cncf`, `terraform`, `ibmcloud`, `awscloud`, `quantum-attestation`, `cloud-posture`, `conformance-packs`, `cspm`) |
| Known module pages | 19 | `/modules/` plus `ai-security`, `identity`, `supply-chain`, `dspm`, `threat-intel`, `vulnerability`, `api-security`, `incident-response`, `quantum-security`, `appsec`, `compliance`, `analytics`, `cloud-security`, `runtime-security`, `network-security`, `detection-engineering`, `digital-forensics`, `red-team` |

The root `/` is served by `index.html` itself and is not listed in the manifest. `scripts/build-pages.sh` creates identical `index.html` copies for every manifest route and writes the standard `404.html` fallback.

### Composite build verification

```text
bash scripts/build-pages.sh
bash scripts/verify-pages-build.sh
==> Pages verification passed: 210 checks.
```

Each of the 73 manifest routes is checked for an existing, byte-identical `index.html`; the remaining checks cover static docs, diagram embeds, navigation links, bundled assets, and browser-secret/service-role guards.

## 2. Public and static browser sweep

Command: `node route-sweep.mjs public` (local Playwright helper; results archived as text/JSON in the session temp directory).

- **35 routes** tested: 23 public/auth SPA routes (including `/`, auth pages, `/logout/`), plus 12 static surfaces such as `/animation.html`, `/marketing/`, `/docs/`, `/pilot/`, `/api/`, `/fabric/`, `/nexus/`, and docs-reader routes.
- **Result:** all 35 returned HTTP 200; **0 console errors, 0 page errors, 0 failed requests, 0 broken internal anchors, 0 broken images**.
- **Known non-app exceptions:** `/api/` is vendor ReDoc HTML with 10 native section `h1`s; `/docs/PRODUCT_STATUS.md` is raw markdown with no `h1`; `/nexus/` is a redirect shim to `/fabric/`. These are not React marketing pages.
- Homepage DOM check: one `h1` (`Know what cryptography protects your business before attackers do.`) and the 15 required section regions in order — `home` → `problem` → `platform` → `walkthrough` → `modules` → `showcase` → `cloud`/`enterprise` → `architecture` → `open-source` → `journey` → `pricing` → `beta` → `console` → `get-started` — followed by `SiteFooter`.
- Homepage architecture anchor is now `#architecture`; the stale `#maps` link was removed.

## 3. Authenticated route sweep without a session

Command: `node route-sweep.mjs app` — 52 routes: 33 core/enterprise routes, 18 known module pages, `/modules/`, and the intentionally unsupported dynamic probe `/assets/demo-asset/`.

- **51 of 52** returned HTTP 200 and redirected cleanly to `/login` when unauthenticated, with one `h1` (`Sign in to your workspace.`), 0 console/page/request errors, and no broken anchors/images.
- `/assets/demo-asset/` is a dynamic asset id not present in the static manifest. It returned the expected **HTTP 404 fallback**, rendered `/login` with the SPA intact; the single 404 response is browser-level and expected for an unknown dynamic id. This documents the remaining dynamic-route boundary rather than hiding it.
- No authenticated customer/tenant data was accessed during this sweep.

## 4. Static demo console sweep

Setup: `localStorage['rivicq.demo']='1'`, `localStorage['app_edition']='community'`, `localStorage['rivicq.theme']='dark'`.

- **34 routes** tested: `/dashboard/` through `/modules/`, the 13 `/enterprise/*` pages, illustrative gated routes (`/security/ai/`, `/connectors/hsm/`, `/crm/`, `/admin/`), and `/modules/cloud-security/`.
- **Result:** all 34 returned HTTP 200; **0 console errors, 0 page errors, 0 failed requests, 0 bad API responses**; every route had exactly one `h1`.
- Enterprise-only and admin/CRM role gates render locked/insufficient-role states for the community operator demo while keeping a semantic `h1`. Dynamic API calls are gated by `isDemo || !backendReachable`; client-side demo scanning remains handled by the in-browser adapter.
- Before remediation, this sweep recorded repeated 404s for `/api/v1/inventory/assets`, `/inventory/summary`, `/analytics/insights`, `/cloud/resources/summary`, `/security/events`, and per-page endpoints. Those counts are now zero.
- Console layout intentionally has no public `SiteFooter`; public/auth pages do.

## 5. Responsive checks

Command: Playwright helper at viewports 390×844 (mobile), 768×1024 (tablet), and 1440×900 (desktop) on `/`, `/pricing/`, `/beta/`, `/login/`, `/contact/`, `/request-demo/`.

- **18/18 checks passed:** HTTP 200, exactly one `h1`, 0 console/page/request errors, `scrollWidth === viewport width`, and no non-fixed overflowing element detected.
- Screenshot evidence includes desktop/mobile homepage, pricing, beta, maps, animation, and dark/light pairs for contact, maps, product/CSPM, and request-demo — see [website-redesign/DELIVERY_REPORT.md](website-redesign/DELIVERY_REPORT.md).

## 6. Live deployment recheck (2026-12-31)

- Published source `f0dd783` to `gh-pages` commit `284a719`; confirmed with `git ls-remote origin refs/heads/gh-pages`. GitHub Pages propagation made the newly added direct routes return 404 briefly; after propagation, `/modules/`, `/modules/ai-security/`, and `/logout/` returned HTTP 200.
- Re-ran the public/static, app, demo-console, and responsive Playwright helpers against <https://rivicq.github.io/RivicQ_CSPM_EaaS/> with live HTTP checks:
  - **35 public/static routes:** all HTTP 200, 0 console/page/request errors, 0 broken anchors/images (same expected vendor ReDoc/raw-markdown `h1` exceptions).
  - **52 app routes without session:** 51 HTTP 200 redirecting to `/login`; `/assets/demo-asset/` returns the expected HTTP 404 fallback.
  - **34 demo console routes:** all HTTP 200, 0 console/page/request errors, 0 bad API responses, one `h1` each, 34 routes rendered in gated/demo state as designed.
  - **Responsive 18/18:** pass at 390×844, 768×1024, and 1440×900 with no overflow or errors.

## 7. Remaining route limitations

- Dynamic `/assets/:id` URLs for arbitrary ids and unknown `/modules/:id` values cannot be pre-rendered statically; they render the SPA fallback through `404.html` with HTTP 404.
- `/logout/` is a public manifest route and resolves, but actual session termination requires the live auth backend or client session logic.
- No route sweep can prove hosted backend behavior; those flows remain covered by Go tests and existing integration suites where available.
