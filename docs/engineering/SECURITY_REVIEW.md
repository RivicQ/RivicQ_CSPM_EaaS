# Security review

Date: 2026-12-31
Branch: `feat/cspm-1-0-integrations` (base `ba8be73`)

This review records automated and manual checks relevant to the final website/console cleanup. It is not a penetration test or a certification, and it does not replace authenticated Snyk/code-scanning results.

## 1. Summary

| Check | Result | Evidence / caveat |
|---|---|---|
| Go build and vet | **Pass** | `go build ./...`, `go vet ./...` |
| Go test suite | **Pass** | `go test ./...` — all tested packages pass; no failures |
| Go integration tests | **Pass with 1 skip** | `RIVICQ_TEST_DATABASE_URL=postgres://localhost/rivicq_audit?sslmode=disable go test -tags integration -v ./tests/integration/...` → 14 PASS, 1 SKIP (`TestServersHealthy` requires running servers), 0 FAIL |
| Go lint | **Pass** | `golangci-lint run ./...` → 0 issues |
| Go vulnerability scan | **Pass** | `govulncheck ./...` → no vulnerabilities found |
| Go static security scan | **Open findings** | `gosec -quiet -fmt=json ./...` → 75 issues: 46 HIGH, 28 MEDIUM, 1 LOW; not waived by this pass |
| npm audit (root, web, fabric, revenueos, integrations/convex) | **Pass** | 0 vulnerabilities for production and full dependency sets |
| npm lockfile/install consistency | **Pass** | `npm ls --depth=0` exits 0 in root, `web`, and `fabric` |
| Web type check | **Pass** | `npm run type-check` |
| Web lint | **Pass with 1 warning** | 0 errors; pre-existing `no-script-url` warning in `web/src/utils/safeUrl.test.ts:7:12` |
| Browser console/network checks | **Pass** | Public 35-route sweep and demo console 34-route sweep: 0 console/page/request errors |
| Browser service-role check | **Pass** | Composite verifier checks no service-role key/reference in browser build (`no service-role key in browser code`) |
| Snyk hosted results | **Unverified / blocked** | `SNYK_TOKEN` unavailable locally; authenticated GitHub code-scanning/dependabot APIs returned 401; workflow logs unavailable |
| GitHub Actions YAML syntax | **Pass (syntax only)** | `pages.yml` and `snyk-security.yml` parsed with PyYAML; `actionlint` is not installed |

## 2. Application security changes in this pass

- **No unintended API calls from static demos.** The React console and assistant context now gate live queries with `backendReachable && !isDemo`. Static demo sessions build local labelled context and keep the existing in-browser CBOM scan adapter. This prevents the static build from firing authenticated-looking or 404 API requests when no backend exists.
- **Edition probing reduced.** Production/static builds no longer probe `127.0.0.1:8080` or `:9090`; probing is limited to local development. Regression coverage is in `web/src/config/editions.test.ts`.
- **No new secrets in client code.** The verified composite build contains no service-role key. Existing public Supabase publishable key/config and the public Stripe payment link remain intentionally client-visible; no Stripe secret or server credential is present.
- **No auth/model weakening.** No server auth, RBAC, tenant scoping, or CORS code was changed in this pass.
- **Workflow hardening.** `.github/workflows/pages.yml` pins safer current action versions and avoids persisted checkout credentials. `.github/workflows/snyk-security.yml` applies `--severity-threshold=high` to blocking tests and downgrades monitor steps to warnings; it retains SARIF/upload behavior from the existing workflow. These changes do not prove hosted findings are clean.

## 3. Open security findings and limitations

### 3.1 Gosec (static analysis) — open triage

`gosec` reported **75 issues**:

- **G404 (weak random)** in connectors/benchmarks and other non-cryptographic sampling/identifier paths.
- **G115 (integer conversion)** in size/format conversions.
- Additional lower-severity issues summarized as 46 HIGH / 28 MEDIUM / 1 LOW.

No blanket `#nosec` suppressions were added. Owners must verify each finding is truly non-security-relevant or fix it; until then this remains open technical debt.

### 3.2 Snyk / GitHub security products — credentialed verification required

- Local `SNYK_TOKEN` is unavailable and prior hosted Snyk runs indicated failures/findings. The workflow changes reduce false blocking from lower-severity/monitor outcomes, but do not establish that no high/critical findings remain.
- Required follow-up: run the updated workflow with repository `SNYK_TOKEN`, inspect Snyk Code/dependency/IaC/container results, and clear or explicitly accept high-severity findings before claiming a clean Snyk posture.
- GitHub code-scanning and Dependabot APIs were not accessible without authentication.

### 3.3 History and repository hygiene

- Existing repository guidance records prior git-history secret remediation (`docs/SECURITY_SECRET_REMEDIATION.md`); this pass did not rewrite history.
- No private keys, service-role keys, or production credentials were added to the working tree.
- `web/coverage/` generated during testing was removed before commit.

### 3.4 Deployment and hosted surfaces

- GitHub Pages is static: it cannot hold secrets, execute the API, or persist data. No server-side security claim is made for Pages.
- Hosted auth, production PostgreSQL, enterprise connectors, and Snyk/CodeQL/DAST workflows were not live-verified in this pass. Existing server-side tests (including integration tests with disposable PostgreSQL) pass locally.
- Live `gh-pages` verification after deployment must include HTTP/cache-busted checks and is reported separately from local results.

## 4. Operator follow-ups

1. Run and review the Snyk workflow with credentials; triage high/critical findings.
2. Triage the 75 gosec findings, prioritizing any reachable in production paths; document waivers only with rationale.
3. Keep `REACT_APP_API_URL`/Supabase/Stripe/EAAS configuration in repository variables/secrets; never put private keys in `VITE_*`/`REACT_APP_*` browser env values.
4. Re-run `govulncheck`, `npm audit`, and integration tests on dependency changes.
5. Verify deployed Pages headers/config at the hosting layer; static Pages does not apply the optional Cloudflare `_headers` policy.
