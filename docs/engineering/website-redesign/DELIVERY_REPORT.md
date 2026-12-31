# Website redesign delivery report

Repository: `RivicQ/RivicQ_CSPM_EaaS`
Branch: `feat/cspm-1-0-integrations`
Base commit: `ba8be73` (contains earlier redesign commits `b05e66d`, `c405b7d`, `846942f`)
Current pass: engineering cleanup, console/static-demo hardening, final QA and refreshed evidence on top of `ba8be73`; source commits through `f0dd783` pushed, `gh-pages` deployment `284a719` built from that source. A later docs-only verification addendum does not change the published artifact.
Live site: <https://rivicq.github.io/RivicQ_CSPM_EaaS/>

## 1. Objective and scope

Audit the public and console experience, keep the one-product homepage and honest capability status, remove static-host console errors, make deep links consistent, validate the composite artifact, and refresh screenshots and engineering documentation. No backend feature was added and no product claim was upgraded beyond what the repository supports.

## 2. What changed at a glance

- Rebuilt `web/src/pages/Home.tsx` earlier around a shared public shell with 15 anchored sections in the mandated order; this pass corrected the stale `#maps` anchor to the real `#architecture` section.
- Added a shared public header, footer and beta form (`SiteHeader`, `SiteFooter`, `BetaAccessForm`) used across the homepage and public pages, plus shared auth chrome/footer/back navigation in `AuthChrome` for `AuthPage`, `DemoWelcome`, `EditionSwitcher`, and `OAuthCallback`.
- Added a plan catalog layer (`web/src/data/plans.ts`) mirroring `internal/platform/catalog.go`, reused by the homepage pricing section and `/pricing`.
- Added `/beta` and refreshed `/pricing` with honest Stripe-hosted checkout copy.
- Replaced hardcoded route lists in `scripts/build-pages.sh` and `scripts/verify-pages-build.sh` with one 73-route manifest (`scripts/spa-routes.txt`), covering public/auth, console/enterprise, and every known security-module page.
- Removed production localhost edition probing and disabled live API queries during static/demo sessions, eliminating the console's 404 network noise while preserving labelled demo data and the in-browser CBOM scan flow.
- Refreshed screenshots (including dark/light pairs for contact, maps, product/CSPM, request-demo) and added ten engineering documents under `docs/engineering/`.

## 3. Homepage section order (verified in built DOM)

| # | Section | Anchor | Component |
|---|---------|--------|-----------|
| 1 | Hero | `#home` | `Home.tsx` hero |
| 2 | Security problem | `#problem` | `Home.tsx` |
| 3 | What RivicQ does | `#platform` | `Home.tsx` |
| 4 | Product walkthrough (Discover, Identify, Assess, Prepare, Monitor, Manage) | `#walkthrough` | `ProductWalkthrough.tsx` |
| 5 | Platform modules | `#modules` | `Home.tsx` |
| 6 | Interactive showcase | `#showcase` | `ShowcaseSection.tsx` |
| 7 | Cloud architecture | `#cloud-enterprise` wrapper / `#cloud` | `CloudEnterpriseSection.tsx` |
| 8 | Enterprise architecture | `#enterprise` | `CloudEnterpriseSection.tsx` |
| 9 | Architecture diagrams | `#architecture` | `Home.tsx` + `FeaturedDiagrams.tsx` |
| 10 | Open source | `#open-source` | `OpenSourceSection.tsx` |
| 11 | Open source → enterprise journey | `#journey` | `OpenSourceSection.tsx` |
| 12 | Pricing | `#pricing` | `AccessSection.tsx` |
| 13 | Beta access | `#beta` | `AccessSection.tsx` |
| 14 | Console access | `#console` | `AccessSection.tsx` |
| 15 | Final CTA + footer | `#get-started` | `AccessSection.tsx` + `SiteFooter` |

The ordering is checked by `web/src/pages/Home.scanFallback.test.tsx` and was re-checked against the built composite DOM: one `h1` and the 15 section regions appear in this order before `SiteFooter`.

## 4. Design system and consistency

- Public surfaces use Prism/Nebula tokens (`web/src/theme/nebulaSurfaces.ts`, `websiteChrome.ts`); the existing source-scan test for `Home.tsx` still passes.
- One shared 1536px grid (`Container maxWidth="xl"`) and shared `Section` / `SectionIntro` pattern align hero copy, eyebrows, headings and body states across homepage sections, header and footer.
- Status chips use one vocabulary from `STATUS_META` in `web/src/data/websiteContent.ts` (`Completed and tested`, `Implemented but not fully tested`, `Partially implemented`, `Planned`, `Blocked`) with plain-language detail.
- Dark and light themes are supported via `localStorage['rivicq.theme']`; screenshots now include both modes for representative pages.
- Auth/public pages share the same logo, theme toggle, footer, and back navigation; the decorative top stage rail in `ArchifySurface.tsx` fits 390px screens.

## 5. Header and navigation (`SiteHeader.tsx`)

- Primary links: Home, Platform, How It Works, Architecture, Cloud & Enterprise, Open Source, Documentation, Pricing.
- Primary actions: theme toggle, Console Access (`/dashboard`), Beta Access (`/beta`).
- Anchor links scroll on `/` and navigate home with `location.state.scrollTo` from other pages; external links use the Pages base path.
- Mobile drawer navigation, accessible names and focus-visible states are preserved from the shared Prism chrome.

## 6. Footer (`SiteFooter.tsx`)

- Four link columns: Platform, Product & access, Resources, Company & legal.
- Legal/static-site disclaimer and trademark notice are carried in the footer.
- Internal footer routes resolve; auth and demo pages now include the shared footer, while the authenticated console layout intentionally omits the public footer.

## 7. Hero

- H1: “Know what cryptography protects your business before attackers do.”
- Three actions: Explore the Platform, Explore Open Source, Request Beta Access.
- Six stage chips (Discover → Identify → Assess → Prepare → Monitor → Manage) link into the walkthrough and showcase areas.
- Capability chips: CycloneDX CBOM, Policy gate · CI, PQC readiness · ML-KEM / ML-DSA, Community Apache-2.0 · Enterprise licensed.
- No auth-based auto-redirect blocks public reading.

## 8. Security problem and what RivicQ does

- Six problem cards (cryptography across the estate, quantum sequencing, policy drift, divergent cloud/supply-chain/OT views, evidence under review, findings vs migration plan) drawn from `PROBLEM_CARDS`.
- Four-step “what RivicQ does” sequence with numbered cards and a single boundary statement.
- Current public status and next move are shown from `PUBLIC_STATUS_NEXT_MOVE` / `PUBLIC_STATUS_LINE`; control mappings are explicitly labelled as not certifications.

## 9. Product walkthrough and platform modules

- Six walkthrough stages with interactive selection and an in-page stage panel; each stage lists inputs, outputs, evidence and honest boundaries.
- Four `MODULE_GROUPS` (Discover & inventory, Analyze & decide, Govern & operate, Extend & integrate) display grouped module cards, each with a vocabulary status chip and the boundary statement.
- Static Pages does not pretend to run stage scans in the walkthrough; it points to the labeled demo and console.

## 10. Interactive showcase

- `ShowcaseSection.tsx` explains “what you see / what you can do / how cryptographic risk is represented”.
- `HomeScanDemo.tsx` preserves the Pages fallback: “Run demo scan” authenticates the demo account and routes into `/scanner?target=…&autostart=1`.
- Demo data is labeled; the static build never claims a live scan. Covered by `Home.scanFallback.test.tsx`.
- In the console, the in-browser adapter (`web/src/demo/scanDemo.ts`) answers scan endpoints for the labelled demo; all unrelated live queries are now gated off so static demo routes produce zero API 404s.

## 11. Cloud and enterprise architecture

- **Cloud architecture:** five-layer grid (Pages/docs/demos, separately deployed Go API + PostgreSQL, shared CLI/API discovery, licensed connectors/governance, EaaS sandbox on `:9091` noted as not the CSPM scanner). Links to `docs/read.html?doc=ARCHITECTURE.md`, `RENDER.md`, and `EAAS_DEPLOYMENT.md`. Explicit note that GitHub Pages cannot hold secrets or persist data.
- **Enterprise architecture:** boundary cards for identity & access, connectors & credentials, cloud/Kubernetes scope, evidence/compliance/SIEM, each with vocabulary status. SIEM status reflects repository reality; CTAs route to `/enterprise` and `/request-demo`.

## 12. Architecture diagrams

- Twelve Archify diagrams are surfaced via `FeaturedDiagrams` and deep-dive buttons (`/product/cspm`, `/cbom`, `/pqc`, `/enterprise`, `/security`, `/maps`).
- Archify embeds use the existing motion-safe embed contract (verified by composite build checks). `/maps/` and `/maps` deep links resolve directly in the static manifest.

## 13. Open source and enterprise journey

- Apache-2.0 engine, clone/test/scan commands, feature list, limits list, GitHub repository, docs hub and CONTRIBUTING links. Limits appear alongside capabilities; nothing implies Community is the Enterprise control plane.
- Four stages (community → paid control plane → enterprise → managed) mapped to `OS_TO_ENTERPRISE`, plus the enterprise onboarding list and CTAs to `/beta`, `/request-demo`, `/pricing`.

## 14. Pricing and Stripe status

- **Fact in repo:** `internal/platform/catalog.go` defines EUR list prices (Trial €0, Developer €0, Startup €490/month, Professional €1,490/month, Enterprise custom). `web/src/data/plans.ts` mirrors this; `professional` is publicly named **Growth** on the site.
- `/pricing` and the homepage pricing section both use `PlanCards` + catalog plans; the duplicate “custom” tier is filtered from the public pricing page.
- **Stripe:** the frontend contains a Stripe-hosted payment link (`https://buy.stripe.com/aFadR99Pr0cldxT4Qf0ZW00`, env override `REACT_APP_STRIPE_PAYMENT_LINK_URL`). Copy states it is Stripe-hosted checkout, card data never touches RivicQ, no Stripe secret key is in the frontend, and RivicQ confirms plan/entitlements after payment.
- **Server truth:** `internal/platform/payments.go` remains the stub (`/billing/checkout` returns `not_configured` unless configured, and no live PSP entitlement flow is claimed). Zero-euro plans route to `/register`; paid plans route to `/beta`; Enterprise routes to `/request-demo`.
- `docs/PRODUCT_STATUS.md` describes `/pricing` and `/beta` accurately; no billing behavior changed in this pass.

## 15. Beta access (`/beta`)

- Route in `App.tsx`; page composes `PublicShell`, beta offer summary, processing steps, limitations and `BetaAccessForm`.
- `BetaAccessForm` validates the same required fields/limits as the beta intake API:
  - with `REACT_APP_EAAS_API_URL` set, POSTs to `/api/beta/v1/registrations` and shows `received_pending_review` status/reference (no success beyond “received for review”);
  - without it, prepares a `mailto:sales@rivicq.com` draft and states that nothing was sent or stored.
- The composite Pages build has no `REACT_APP_EAAS_API_URL` by default (workflow forwards optional variable `vars.REACT_APP_EAAS_API_URL`), so the live beta form uses the email-draft path unless configured. Tests: `web/src/components/brand/BetaAccessForm.test.tsx`.

## 16. Console access, auth chrome, and supporting updates

- Console cards explain real sessions require a deployed API/console, linking to `/login`, `/register`, `/demo`. Final CTA summarizes: start with open source, evaluate the platform, adopt enterprise when scope demands it.
- **Auth chrome:** `AuthChrome` now supplies a mode-aware `BrandLogo`, optional header extra (edition chip), “Back to site” link, and shared `SiteFooter`. `AuthPage` uses it; `DemoWelcome` and `EditionSwitcher` add the footer/back link; `OAuthCallback` has semantic `h1` error/loading states and a return-to-sign-in action.
- **Static demo hygiene:** `editions.ts` no longer probes localhost in production; React Query calls in `Layout`, `useWorkspaceContext`, and affected pages are gated on `backendReachable && !isDemo`; the client demo adapter remains solely for in-browser CBOM scans.
- **Deep links:** `scripts/spa-routes.txt` centralizes 73 static routes; build/verify checks confirm every entry matches root `index.html` and composite verification passes **210 checks**.
- **Docs/build:** `scripts/build-pages.sh` and `scripts/verify-pages-build.sh` are the single build/verify path used by Pages and Cloudflare; `docs/read.html` and docs hub links retain the existing docs allow-list and bundle checks.
- **Workflows:** `.github/workflows/pages.yml` deploys on push to `main` plus manual dispatch after build verification; `.github/workflows/snyk-security.yml` uses high-severity thresholds and warning-only monitor steps with updated action versions.

## 17. Verification evidence (current build)

- `web`: `npm run type-check` pass; `npm run lint` 0 errors / 1 pre-existing `safeUrl.test.ts` warning; Jest **27 suites / 79 tests** pass; Vite build pass.
- Composite: `bash scripts/build-pages.sh` + `bash scripts/verify-pages-build.sh` pass with **210 checks** (73 manifest route entries).
- Public/static Playwright sweep (35 routes): all HTTP 200, **0 console/page/request errors**, 0 broken anchors/images. Expected non-app exceptions: `/api/` vendor ReDoc has multiple native `h1`s, raw `/docs/PRODUCT_STATUS.md` has no `h1`, `/nexus/` redirects to `/fabric/`.
- Unauthenticated app sweep (52 routes): 51 HTTP 200 redirecting to `/login`; `/assets/demo-asset/` returns the documented dynamic 404 fallback plus login UI; 0 h1 issues on valid routes.
- Static demo console sweep (34 routes, `rivicq.demo=1`): all HTTP 200, **0 console/page/request errors and 0 bad API responses**; every route has one `h1`; gated enterprise/role pages render locked states.
- Responsive sweep (390×844, 768×1024, 1440×900; `/`, `/pricing/`, `/beta/`, `/login/`, `/contact/`, `/request-demo/`): 18/18 pass, no horizontal overflow, 0 errors.
- Go: `go build ./...`, `go vet ./...`, `go test ./...` pass; integration tests 14 pass / 1 skip / 0 fail with disposable local PostgreSQL; `golangci-lint` 0; `govulncheck` no vulnerabilities; `gosec` 75 open findings documented in `docs/engineering/SECURITY_REVIEW.md`.
- npm audits 0 vulnerabilities across root, `web`, `fabric`, `revenueos`, `integrations/convex`.

## 18. Screenshot evidence

Location: `docs/engineering/website-redesign/`

| Before | After |
|--------|-------|
| `before-home-desktop.jpg` | `after-home-desktop.jpg` (full page), `after-home-hero.jpg` (viewport) |
| `before-home-mobile.jpg` | `after-home-mobile.jpg` (full page), `after-home-mobile-hero.jpg` (viewport) |
| `before-pricing.jpg` | `after-pricing.jpg` |
| `before-archify-maps.jpg` | `after-archify-maps.jpg`, plus `after-maps-dark.jpg` / `after-maps-light.jpg` |
| `before-animation.jpg` | `after-animation.jpg` |
| — | `after-beta.jpg` (new page) |
| — | `after-contact-dark.jpg` / `after-contact-light.jpg` |
| — | `after-product-cspm-dark.jpg` / `after-product-cspm-light.jpg` |
| — | `after-request-demo-dark.jpg` / `after-request-demo-light.jpg` |

All after images were regenerated from the current `web/build` composite with Playwright at 1440×900 (390×844 for mobile home) and dark/light theme where paired. No page console errors occurred during capture.

## 19. Commits, deployment, and remaining limitations

Commits on `feat/cspm-1-0-integrations`:

1. Earlier base history (included in `ba8be73`): `b05e66d` — public one-product homepage and honest access paths; `c405b7d` — redesign evidence/build inputs; `846942f` — direct SPA route entries; plus the earlier delivery report commit.
2. Current pass on top of `ba8be73` (pushed to `origin/feat/cspm-1-0-integrations`): `16a6aae` web demo/auth fixes, `ae9e7d4` route manifest/build checks, `eca1637` workflow hardening, `f0dd783` engineering docs/screenshots/report refresh. A subsequent docs-only verification addendum records the live evidence below.

Deployment: `.github/workflows/pages.yml` now runs on push to `main` and manual `workflow_dispatch`, building and verifying before publishing. The release deployment was performed from verified source `f0dd783` with `SKIP_BUILD=1 bash scripts/deploy-gh-pages.sh`, producing `gh-pages` commit `284a719` (`deploy: gh-pages f0dd783`). Live verification after GitHub Pages propagation reproduced the local sweeps against <https://rivicq.github.io/RivicQ_CSPM_EaaS/>: 35 public/static routes with 0 errors, 52 app routes (51 HTTP 200 → login plus the expected dynamic fallback), 34 demo console routes with 0 errors / 0 bad API responses, and 18/18 responsive checks.

Remaining limitations (unchanged, stated honestly on the site/docs):

- **Stripe:** hosted payment link only; no server-side Stripe adapter/webhook entitlement flow in this repo. Plan activation is manual confirmation by RivicQ.
- **Beta intake:** the static Pages build does not call the EaaS intake API unless `REACT_APP_EAAS_API_URL` is configured; otherwise it prepares a `mailto:` draft.
- **Console:** real sessions need a separately deployed API; the Pages build is a static front door with labeled demo data, and demo/offline pages make no live API calls.
- **Enterprise:** contract-only, no self-serve checkout; production Enterprise remains blocked by external configuration per `PUBLIC_STATUS_NEXT_MOVE`.
- **GitHub Pages SPA:** 73 known static routes are pre-rendered with HTTP 200 entries; arbitrary `/assets/:id`, unknown module ids, and unknown paths still use `404.html` (SPA renders, HTTP 404).
- **Security tooling:** hosted Snyk/code-scanning results were not verifiable without credentials; local gosec findings remain open for triage. See `docs/engineering/SECURITY_REVIEW.md`.
- **Live verification:** completed 2026-12-31 against `gh-pages` `284a719`; the live browser/HTTP results match the local composite build and are recorded in section 19 and `docs/engineering/FINAL_ENGINEERING_REPORT.md`. GitHub Pages propagation caused newly added direct routes to return 404 briefly before becoming 200.
