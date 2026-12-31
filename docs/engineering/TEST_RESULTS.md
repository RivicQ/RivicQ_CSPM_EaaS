# Test results

Date: 2026-12-31
Base: `ba8be73`
Environment: macOS (darwin, arm64), Go 1.26.12, Node v26.7.0, npm 11.19.0, Playwright 1.65.1 with Chromium, PostgreSQL accepting local connections (disposable database `rivicq_audit`).

## 1. Commands and results

| Gate | Command | Result |
|---|---|---|
| Go build | `go build ./...` | **Pass** |
| Go vet | `go vet ./...` | **Pass** |
| Go tests | `go test ./...` | **Pass** — 35 packages with tests report `ok`; 27 packages have no test files; 0 failures |
| Go integration tests | `RIVICQ_TEST_DATABASE_URL='postgres://localhost/rivicq_audit?sslmode=disable' go test -tags integration -v ./tests/integration/...` | **Pass** — 14 PASS, 0 FAIL, 1 SKIP (`TestServersHealthy`, requires running servers) |
| Go lint | `golangci-lint run ./...` | **Pass** — 0 issues |
| Go vulnerability scan | `govulncheck ./...` | **Pass** — no vulnerabilities found |
| Go static security scan | `gosec -quiet -fmt=json ./...` | **Open** — 75 issues (46 HIGH, 28 MEDIUM, 1 LOW); triage recorded in `SECURITY_REVIEW.md` |
| npm lock/install consistency | `npm ls --depth=0` in root, `web`, `fabric` | **Pass** — exit 0 |
| npm audits | `npm audit --omit=dev` and `npm audit` in root, `web`, `fabric`, `revenueos`, `integrations/convex` | **Pass** — 0 vulnerabilities |
| Web type check | `npm run type-check` (`web`) | **Pass** |
| Web lint | `npm run lint` (`web`) | **Pass** — 0 errors, 1 pre-existing warning (`web/src/utils/safeUrl.test.ts:7:12 no-script-url`) |
| Web unit tests | `CI=true npm run test:ci -- --runInBand` (`web`) | **Pass** — **27 suites, 79 tests**, 0 failed |
| Web production build | `CI=true npm run build` (`web`) | **Pass** — Vite build completed |
| Composite Pages build | `bash scripts/build-pages.sh` | **Pass** — produced `web/build/` composite |
| Composite verification | `bash scripts/verify-pages-build.sh` | **Pass** — **210 checks** |
| Public/static browser sweep | Playwright `route-sweep.mjs public` | **Pass** — 35 routes, all HTTP 200, 0 console/page/request errors, 0 broken anchors/images |
| Unauthenticated app route sweep | Playwright `route-sweep.mjs app` | **Pass with expected boundary** — 51/52 HTTP 200 and redirect to `/login`; dynamic `/assets/demo-asset/` returns documented 404 fallback; 0 h1 issues |
| Static demo console sweep | Playwright `console-sweep.mjs` with `rivicq.demo=1` | **Pass** — 34 routes, all HTTP 200, **0 console/page/request errors**, **0 bad API responses**, one `h1` per route |
| Responsive checks | Playwright at 390×844, 768×1024, 1440×900 on 6 key public/auth pages | **Pass** — 18/18, no horizontal overflow, 0 errors |
| Screenshot capture | Playwright against current local build | **Pass** — 16 refreshed/added `after-*` JPEGs, 0 page console errors |
| Workflow YAML parse | Python PyYAML load of `pages.yml` and `snyk-security.yml` | **Pass (syntax only)** — `actionlint` not installed |
| Live deployment sweeps (35 public/static, 52 app, 34 demo console, 18 responsive) | Playwright against <https://rivicq.github.io/RivicQ_CSPM_EaaS/> after `gh-pages` deployment `284a719` | **Pass** — same results as local; newly added `/modules/`, `/modules/ai-security/`, `/logout/` returned 200 after Pages propagation |
| Hosted Snyk/GitHub security APIs | Requires credentials | **Blocked / not verified** |

## 2. Comparison with prior reported baseline

| Metric | Previously reported | Current verified |
|---|---|---|
| Web Jest suites | 22 | **27** |
| Web Jest tests | 56 | **79** |
| Composite Pages verification checks | 130 | **210** |
| Static direct SPA entries | 16 common routes | **73 manifest routes** |
| Static demo console 404 API responses | Widespread | **0** |
| Public browser console/network errors | Previously cleaned in an earlier base; edition probe and auth issues remained | **0 across 35 routes** |

No tests were weakened or removed to reach these counts. The new suite (`web/src/config/editions.test.ts`) adds three tests for edition resolution and static production behavior.

## 3. Browser sweep detail

- **Public/static (35):** 23 public/auth SPA routes (including `/`, `/login/`, auth flows, `/switcher/`, and `/logout/`) plus 12 static surfaces: `/animation.html`, `/archify/site/index.html`, `/archify/site/index.html#diagrams`, `/marketing/index.html`, `/marketing/showcase.html`, `/docs/index.html`, `/docs/read.html?doc=ARCHITECTURE.md`, `/pilot/`, `/api/`, `/fabric/`, `/nexus/`, `/docs/PRODUCT_STATUS.md`. All HTTP 200, no app errors.
  - Expected exceptions: `/api/` is vendor ReDoc with 10 native `h1`s; raw `/docs/PRODUCT_STATUS.md` has no `h1`; `/nexus/` redirects to `/fabric/`.
- **App routes without session (52):** 33 core/enterprise routes + `/modules/` + 18 known module pages + `/assets/demo-asset/`; all but the dynamic asset route returned HTTP 200 and redirected to `/login`; one `h1` each, no app errors.
- **Demo console (34):** all core/enterprise/module routes tested at 1440×900 with client demo session; all HTTP 200, one `h1` each; enterprise/role gates show locked or insufficient-role states without network errors.
- **Responsive (18):** `/`, `/pricing/`, `/beta/`, `/login/`, `/contact/`, `/request-demo/` at mobile/tablet/desktop; scroll width exactly matched viewport width and no non-fixed element overflowed.

## 4. Known gaps

- Hosted Snyk/code-scanning/Dependabot results remain unverified without credentials; local scans are not a substitute.
- `gosec` findings are open and need triage; no waivers were added.
- Live external cloud connectors, SSO/SAML, hosted EaaS, Stripe entitlement activation, and production PostgreSQL were not exercised because they need deployed infrastructure or customer credentials.
- `TestServersHealthy` skipped because no OSS/Enterprise servers were started for the integration run.
- Deployment/live URL verification is complete for this pass: source `f0dd783` is pushed and deployed as `gh-pages` commit `284a719`; cache-busted live rechecks after GitHub Pages propagation matched the local sweeps (35 public/static with 0 errors, 51/52 app HTTP 200 plus expected dynamic fallback, 34 demo console with 0 errors/0 bad responses, responsive 18/18). See `FINAL_ENGINEERING_REPORT.md` section G.
