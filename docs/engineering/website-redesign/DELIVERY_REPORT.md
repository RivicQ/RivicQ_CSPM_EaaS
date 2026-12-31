# Website redesign delivery report

Repository: `RivicQ/RivicQ_CSPM_EaaS`
Branch: `feat/cspm-1-0-integrations`
Base commit: `a55c0ba`
Commits delivered: `b05e66d`, `c405b7d`, `846942f` (plus this report)
GitHub Pages deployment: `gh-pages` at `2f419e4`
Live site: <https://rivicq.github.io/RivicQ_CSPM_EaaS/>

## 1. Objective and scope

Audit the public experience, then consolidate the GitHub Pages surfaces into one coherent one-product homepage with consistent UX/UI, honest capability status, a clear commercial path, validated build output, and a deployed, curl-verified live site. No backend feature was added and no claim was upgraded beyond what the repository supports.

## 2. What changed at a glance

- Rebuilt `web/src/pages/Home.tsx` around one shared public shell with 15 anchored sections in the mandated order.
- Added a shared public header, footer and beta form (`SiteHeader`, `SiteFooter`, `BetaAccessForm`) used across the homepage and other public pages.
- Added a plan catalog layer (`web/src/data/plans.ts`) mirroring `internal/platform/catalog.go` and reused by the homepage pricing section and `/pricing`.
- Added `/beta` page and route, and refreshed `/pricing` with honest Stripe-hosted checkout copy.
- Extended the composite Pages build with `docs/RENDER.md`, direct SPA route entries, and Pages workflow env plumbing.
- Captured before/after screenshots and validated tests, type-check, lint, composite build and live URLs.

## 3. Homepage section order (verified live)

| # | Section | Anchor | Component |
|---|---------|--------|-----------|
| 1 | Hero | `#home` | `Home.tsx` hero |
| 2 | Security problem | `#problem` | `Home.tsx` |
| 3 | What RivicQ does | `#platform` | `Home.tsx` |
| 4 | Product walkthrough (Discover, Identify, Assess, Prepare, Monitor, Manage) | `#walkthrough` | `ProductWalkthrough.tsx` |
| 5 | Platform modules | `#modules` | `Home.tsx` |
| 6 | Interactive showcase | `#showcase` | `ShowcaseSection.tsx` |
| 7 | Cloud architecture | `#cloud` (wrapper `#cloud-enterprise`) | `CloudEnterpriseSection.tsx` |
| 8 | Enterprise architecture | `#enterprise` | `CloudEnterpriseSection.tsx` |
| 9 | Architecture diagrams | `#architecture` | `Home.tsx` + `FeaturedDiagrams.tsx` |
| 10 | Open source | `#open-source` | `OpenSourceSection.tsx` |
| 11 | Open source → enterprise journey | `#journey` | `OpenSourceSection.tsx` |
| 12 | Pricing | `#pricing` | `AccessSection.tsx` |
| 13 | Beta access | `#beta` | `AccessSection.tsx` |
| 14 | Console access | `#console` | `AccessSection.tsx` |
| 15 | Final CTA + footer | `#get-started` | `AccessSection.tsx` + `SiteFooter` |

The ordering check is enforced by `web/src/pages/Home.scanFallback.test.tsx` and was re-checked on the live site.

## 4. Design system and consistency

- All new surfaces use Prism/Nebula tokens (`web/src/theme/nebulaSurfaces.ts`, `websiteChrome.ts`); no hardcoded dark-only hex values. The existing source-scan test for `Home.tsx` still passes.
- One shared 1536px grid (`Container maxWidth="xl"`) and a shared `Section` / `SectionIntro` pattern across every homepage section, header and footer, so hero copy, eyebrows, headings and body states line up on the same vertical grid.
- Status chips use one vocabulary from `STATUS_META` in `web/src/data/websiteContent.ts`:
  - `Completed and tested`
  - `Implemented but not fully tested`
  - `Partially implemented`
  - `Planned`
  - `Blocked`
- Each status includes a plain-language detail sentence; labels are demonstrated or explained where used.
- Decorative top stage rail in `ArchifySurface.tsx` was tightened on ≤640px viewports so all five stages fit on a 390px screen.

## 5. Header and navigation (`SiteHeader.tsx`)

- Primary links: Home, Platform, How It Works, Architecture, Cloud & Enterprise, Open Source, Documentation, Pricing.
- Primary actions: theme toggle, Console Access (`/dashboard`), Beta Access (`/beta`).
- Anchor links scroll on `/` and navigate home with `location.state.scrollTo` from other pages; external links use the Pages base path.
- Mobile drawer navigation, accessible names and focus-visible states are preserved from the shared Prism chrome.

## 6. Footer (`SiteFooter.tsx`)

- Four link columns: Platform, Product & access, Resources, Company & legal.
- Legal/static-site disclaimer and trademark notice carried into the footer.
- All internal footer routes resolve; `/beta` now exists; `/pricing`, `/maps`, `/dashboard`, `/request-demo`, `/contact`, `/login`, `/register`, `/demo` all exist in `App.tsx`.

## 7. Hero

- H1: “Know what cryptography protects your business before attackers do.”
- Three actions: Explore the Platform, Explore Open Source, Request Beta Access.
- Six stage chips (Discover → Identify → Assess → Prepare → Monitor → Manage) link into the walkthrough and showcase areas.
- Capability chips: CycloneDX CBOM, Policy gate · CI, PQC readiness · ML-KEM / ML-DSA, Community Apache-2.0 · Enterprise licensed.
- The prior auth-based auto-redirect was removed so the public site is readable without a session.

## 8. Security problem and what RivicQ does

- Six problem cards (cryptography across the estate, quantum sequencing, policy drift, divergent cloud/supply-chain/OT views, evidence under review, findings vs migration plan) drawn from `PROBLEM_CARDS`.
- Four-step “what RivicQ does” sequence with numbered cards and a single boundary statement.
- Current public status and next move are shown verbatim from `PUBLIC_STATUS_NEXT_MOVE` / `PUBLIC_STATUS_LINE`; control mappings are explicitly labelled as not certifications.

## 9. Product walkthrough

- Six stages with interactive selection and an in-page stage panel; each stage lists inputs, outputs, evidence and honest boundaries.
- Static Pages builds do not pretend to run stage scans here; the walkthrough explains the workflow and points to the labeled demo and console.
- Covered indirectly by the Home render test (all six stage headings present).

## 10. Platform modules

- Four `MODULE_GROUPS` (Discover & inventory, Analyze & decide, Govern & operate, Extend & integrate) displayed as grouped cards.
- Every module carries a vocabulary status chip and the boundary statement; no unvalidated feature is promoted to “Completed and tested”.

## 11. Interactive showcase

- `ShowcaseSection.tsx` explains “what you see / what you can do / how cryptographic risk is represented”.
- `HomeScanDemo.tsx` preserves the existing Pages fallback: pressing “Run demo scan” authenticates the demo account and routes into `/scanner?target=…&autostart=1`.
- Demo data is labeled; the static build never claims a live scan. Covered by `Home.scanFallback.test.tsx`.

## 12. Cloud architecture

- Five-layer architecture grid (Pages/docs/demos, separately deployed Go API + PostgreSQL, shared CLI/API discovery, licensed connectors/governance, EaaS sandbox on `:9091` noted as not the CSPM scanner).
- Links to `docs/read.html?doc=ARCHITECTURE.md`, `RENDER.md` and `EAAS_DEPLOYMENT.md`.
- Explicit note that GitHub Pages cannot hold secrets or persist data.

## 13. Enterprise architecture

- Boundary cards for identity & access, connectors & credentials, cloud/Kubernetes scope, evidence/compliance/SIEM, each with vocabulary status.
- SIEM status table reflects repository reality; no SIEM integration is claimed as complete.
- CTAs route to `/enterprise` and `/request-demo`.

## 14. Architecture diagrams

- Twelve Archify diagrams surfaced via `FeaturedDiagrams` and deep-dive buttons (`/product/cspm`, `/cbom`, `/pqc`, `/enterprise`, `/security`, `/maps`).
- Archify embeds use the existing motion-safe embed contract (verified by the composite build checks).

## 15. Open source

- Apache-2.0 engine, clone/test/scan commands, feature list, limits list and links to the GitHub repository, docs hub and CONTRIBUTING.
- Limits are shown alongside capabilities; nothing implies the Community edition is the Enterprise control plane.

## 16. Open source → enterprise journey

- Four stages (community → paid control plane → enterprise → managed) mapped to `OS_TO_ENTERPRISE`, plus the enterprise onboarding journey list.
- CTAs to `/beta`, `/request-demo`, `/pricing`.

## 17. Pricing and Stripe status

- **Fact in repo:** `internal/platform/catalog.go` defines EUR list prices (Trial €0, Developer €0, Startup €490/month, Professional €1,490/month, Enterprise custom). `web/src/data/plans.ts` mirrors this; `professional` is publicly named **Growth** — the page never claims it is “Professional”.
- `/pricing` and homepage pricing section both use `PlanCards` + the catalog plans; the duplicate “custom” tier is filtered out of the public page.
- **Stripe:** the frontend contains a Stripe-hosted payment link (`https://buy.stripe.com/aFadR99Pr0cldxT4Qf0ZW00`, env override `REACT_APP_STRIPE_PAYMENT_LINK_URL`). Copy states clearly that it is a Stripe-hosted checkout, that card data never touches RivicQ, that no Stripe secret key is in the frontend, and that RivicQ confirms plan/entitlements after payment.
- **Server truth:** `internal/platform/payments.go` is still the stub (`/billing/checkout` returns `not_configured` unless a payment adapter is configured, and even then does not run a live PSP); no Stripe SDK/webhook verification is claimed. Catalog notes that contradicted the public link were replaced in `PlanCards` with truthful derived notes.
- Zero-euro plans route to `/register`; paid plans route to `/beta`; Enterprise routes to `/request-demo`.
- `docs/PRODUCT_STATUS.md` was updated to describe `/pricing` accurately.

## 18. Beta access (`/beta`)

- New route in `App.tsx`; page composes `PublicShell`, beta offer summary, processing steps, limitations and `BetaAccessForm`.
- `BetaAccessForm` validates the same required fields/limits as the beta intake API and:
  - with `REACT_APP_EAAS_API_URL` set, POSTs to `/api/beta/v1/registrations` and shows `received_pending_review` status/reference (no success claim beyond “received for review”);
  - without it, prepares a `mailto:sales@rivicq.com` draft and states that nothing was sent or stored.
- The composite Pages build has no `REACT_APP_EAAS_API_URL` by default (Pages workflow now forwards optional repo variable `vars.REACT_APP_EAAS_API_URL`), so the live form currently uses the email-draft path.
- Tests: `web/src/components/brand/BetaAccessForm.test.tsx` (validation, API success payload, API failure fallback).

## 19. Console access and final CTA

- Console cards explain real sessions require a deployed API/console, with links to `/login`, `/register`, `/demo`.
- Final CTA summarizes: start with open source, evaluate the platform, adopt enterprise when scope demands it.
- Footer closes every public page.

## 20. Supporting build/docs/CI updates

- `scripts/build-pages.sh`: copies `docs/RENDER.md` into the docs bundle; emits direct SPA route entries (`pricing`, `beta`, `request-demo`, `contact`, `maps`, `dashboard`, `login`, `register`, `demo`, `enterprise`, `product`, `product/cspm`, `cbom`, `pqc`, `security`, `ibm`) so GitHub Pages deep links return HTTP 200 (301 to trailing slash).
- `docs/read.html`: added `RENDER.md` to the viewer allow-list.
- `docs/PRODUCT_STATUS.md`: updated `/` row, `/pricing` row; added `/beta` and `/maps` rows.
- `.github/workflows/pages.yml`: forwards optional `vars.REACT_APP_EAAS_API_URL` into the build env.
- `web/src/components/brand/ArchifySurface.tsx`: mobile rail spacing fix.

## 21. Verification evidence

- `npx tsc --noEmit` — passed.
- `npm run lint` (web) — passed with no errors.
- `CI=true npx react-scripts test --watchAll=false` — **22 suites, 56 tests passed**, including new `BetaAccessForm.test.tsx` (3 tests), `PlanCards.test.tsx` (3 tests) and updated `Home.scanFallback.test.tsx` (3 tests: demo scan fallback, section presence + heading order + theme toggle, token source check).
- `bash scripts/build-pages.sh` — passed; `scripts/verify-pages-build.sh` — **130 checks passed**.
- Local Playwright run against the built `web/build` composite: homepage, pricing, beta, maps, animation — 0 app errors, 0 failed requests, all anchors and required copy present.
- Live Playwright checks after `gh-pages` deploy (cache-busted):
  - `/` — HTTP 200, H1 and all 14 H2 sections present in mandated order, status chips and disclaimers present, 0 console/page errors.
  - `/pricing` — HTTP 200 (via 301 to `/pricing/`), €490/month and €1,490/month, Stripe-hosted checkout copy, Growth label, no stale “checkout disabled” note, 0 errors.
  - `/beta` — HTTP 200 (via 301 to `/beta/`), beta form and static-build notice present, 0 errors.
  - 200 responses verified for `docs/RENDER.md`, `docs/read.html?doc=RENDER.md`, `archify/site/index.html`, `animation.html`, `marketing/showcase.html`, `request-demo/`, `maps/`, `dashboard/`, `login/`, `register/`.

## 22. Screenshot evidence

Location: `docs/engineering/website-redesign/`

| Before | After |
|--------|-------|
| `before-home-desktop.jpg` | `after-home-desktop.jpg` (full page), `after-home-hero.jpg` (viewport) |
| `before-home-mobile.jpg` | `after-home-mobile.jpg` (full page), `after-home-mobile-hero.jpg` (viewport) |
| `before-pricing.jpg` | `after-pricing.jpg` |
| `before-archify-maps.jpg` | `after-archify-maps.jpg` |
| `before-animation.jpg` | `after-animation.jpg` |
| — | `after-beta.jpg` (new page) |

## 23. Commits, deployment, and remaining limitations

Commits on `feat/cspm-1-0-integrations` (pushed to `origin`):

1. `b05e66d` — `feat(web): unify public site with one-product homepage and honest access paths`
2. `c405b7d` — `docs(website): record redesign evidence and wire Pages build inputs`
3. `846942f` — `fix(pages): emit direct SPA route entries for deep links`
4. Delivery report commit — this file

Deployment: `.github/workflows/pages.yml` is `workflow_dispatch`-only and no GitHub API token / `gh` CLI was available in the environment, so the site was deployed with the repository's own `scripts/deploy-gh-pages.sh` (`gh-pages` commit `2f419e4`), which runs the same composite build + verification checks as the workflow. Live validation was performed against <https://rivicq.github.io/RivicQ_CSPM_EaaS/>.

Remaining limitations (unchanged, stated honestly on the site):

- **Stripe:** hosted payment link only; no server-side Stripe adapter/webhook entitlement flow in this repo. Plan activation is manual confirmation by RivicQ.
- **Beta intake:** the static Pages build does not call the EaaS intake API unless `REACT_APP_EAAS_API_URL` is configured; otherwise it prepares a `mailto:` draft.
- **Console:** real sessions need a separately deployed API; the Pages build is a static front door with labeled demo data.
- **Enterprise:** contract-only, no self-serve checkout; production Enterprise remains blocked by external configuration per `PUBLIC_STATUS_NEXT_MOVE`.
- **GitHub Pages SPA:** direct route entries are index copies for the common top-level routes; deeper console routes still rely on `404.html` fallback (content renders, HTTP status 404).
- **Local-only console noise:** when served over plain `http://127.0.0.1`, the pre-existing edition probe tries `:8080`/`:9090`; on HTTPS Pages this does not occur.
