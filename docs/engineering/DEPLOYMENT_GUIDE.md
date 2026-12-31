# Deployment guide

Date: 2026-12-31
Branch: `feat/cspm-1-0-integrations` (release base `ba8be73`)

This guide covers the static composite site deployed to GitHub Pages. It does not deploy the Go API, PostgreSQL, or EaaS; those are separate runtime services documented in `docs/DEPLOYMENT.md`, `docs/RENDER.md`, and `docs/EAAS_DEPLOYMENT.md`.

## 1. Prerequisites

- Node.js 24.x (CI) or the local Node version used for verification; npm lockfiles in `web/` and `fabric/`.
- Go toolchain for backend tests if releasing backend changes.
- Repository checkout on the intended branch; do not deploy an uncommitted working tree.
- GitHub Actions token or SSH access to `git@github.com:RivicQ/RivicQ_CSPM_EaaS.git`.
- For optional live integrations on Pages, configure repository **variables/secrets**; never put private keys in browser-visible `REACT_APP_*` env values.

## 2. Local composite build and verification

```bash
# 1. Clean untracked test output
rm -rf web/coverage

# 2. Build the composite site into web/build/
bash scripts/build-pages.sh

# 3. Verify content, links, route entries, and browser-secret guards
bash scripts/verify-pages-build.sh
# Expected: ==> Pages verification passed: 210 checks.

# 4. Optional local run
node /path/to/local/serve-pages.mjs   # or any static server serving web/build under /RivicQ_CSPM_EaaS/
```

The composite output layout under `web/build/` is:

- `/` React SPA with `404.html` plus one identical `index.html` for each route in `scripts/spa-routes.txt`
- `/docs/`, `/pilot/`, `/marketing/`, `/fabric/`, `/api/`, `/media/`, `/archify/`, `/nexus/` static surfaces

If a new static route is added, add it to `scripts/spa-routes.txt`; do not duplicate route lists in build scripts.

## 3. Automatic GitHub Pages deployment

Workflow: `.github/workflows/pages.yml`

Triggers:
- `push` to `main`
- manual `workflow_dispatch`

Pipeline:
1. Checkout (`actions/checkout@v7`, credentials not persisted).
2. Setup Node 24.x with npm caches for `web` and `fabric` lockfiles.
3. Build composite with `bash scripts/build-pages.sh` and Pages env.
4. Validate with `bash scripts/verify-pages-build.sh`.
5. Publish `web/build` to the orphan `gh-pages` branch with `peaceiris/actions-gh-pages@v4` (`force_orphan: true`).

A failed build or verification stops before publication. The workflow uses `contents: write` and a concurrency group `pages` (not cancel-in-progress) so two deployments do not race.

### Environment and variables

Already supplied in the workflow:

- `REACT_APP_EDITION=community`
- `REACT_APP_SUPABASE_URL` and `REACT_APP_SUPABASE_PUBLISHABLE_KEY` (publishable browser configuration)
- `GENERATE_SOURCEMAP=false`

Optional repository configuration forwarded by the workflow:

- Secret `REACT_APP_API_URL` — live API base URL for a separately deployed backend. Leave unset for static/demo-only Pages.
- Variable `REACT_APP_EAAS_API_URL` — beta intake API base URL; leave unset for the mailto fallback.
- Secret `REACT_APP_ZOHO_BOOKINGS_URL` — optional booking CTA URL.
- Variable `REACT_APP_STRIPE_PAYMENT_LINK_URL` — optional override for the public Stripe-hosted payment link.

Never store `STRIPE_SECRET_KEY`, database URLs, service-role keys, or connector encryption keys in these browser variables.

## 4. Manual SSH deployment (no GitHub token required)

Use this when `gh` CLI/API authentication is unavailable but SSH push access is configured.

```bash
# From repository root on the verified release commit
git status --short                 # must be clean (or only intended deploy artifacts)
bash scripts/build-pages.sh
bash scripts/verify-pages-build.sh
bash scripts/deploy-gh-pages.sh    # optional branch arg defaults to gh-pages
```

`scripts/deploy-gh-pages.sh`:
- builds and verifies unless `SKIP_BUILD=1` (which still runs verification),
- fetches `origin/gh-pages`,
- publishes `web/build` to a temporary detached worktree,
- writes `.nojekyll`,
- commits `deploy: gh-pages <source-sha>`,
- pushes `HEAD:gh-pages` without force to `origin` (or a token-based `pages-github` remote when `GITHUB_TOKEN`/`GITHUB_REPOSITORY` are set).

Do not commit generated `web/build/` artifacts to the feature branch.

## 5. Post-deployment verification

Local success is not deployment proof. Verify remote state and the live URL with cache busting:

```bash
# Confirm the deployed branch head
git ls-remote origin refs/heads/gh-pages

# Cache-busted HTTP checks
for p in "" "pricing/" "beta/" "login/" "dashboard/" "modules/cloud-security/" "docs/" "pilot/" "api/" "marketing/"; do
  curl -fsSIL --max-time 20 "https://rivicq.github.io/RivicQ_CSPM_EaaS/${p}?v=$(date +%s)" | awk -v p="$p" 'BEGIN{s=""} /^HTTP/{s=$2} END{print s, p}'
done
```

Then run a cache-busted Playwright/curl spot check for:
- `/` — one `h1`, 15 sections in order, no console/network errors.
- `/pricing/`, `/beta/`, `/login/`, `/dashboard/` — HTTP 200, expected content, no console errors with a fresh browser context.
- `/modules/cloud-security/` — HTTP 200 entry generated from the manifest.
- `/assets/demo-asset/` — expected 404 fallback (dynamic id), not a failed static route.
- `/api/v1/...` against Pages must not be called by static demo pages; it should return no response from the SPA itself.

Record the `gh-pages` commit hash and live verification results in the final delivery response / website delivery report.

## 6. Rollback

- **Automatic workflow:** revert the offending commit on `main` (or push a fixed commit); the workflow rebuilds and republishes.
- **Manual/SSH:** run `git revert <bad-commit>` on the feature branch, rebuild, verify, and rerun `scripts/deploy-gh-pages.sh`; or check out the previous verified `gh-pages` commit in a clean worktree and rotate the branch with a reviewed deployment commit. Do not rewrite shared history casually.
- Because Pages publication uses an orphan `gh-pages` branch, the source branch remains the reviewable history; keep the deployed source SHA in the deployment commit message (`deploy: gh-pages <source-sha>`).

## 7. Troubleshooting

| Symptom | Check |
|---|---|
| Deep link returns 404 on Pages | Is the path in `scripts/spa-routes.txt`? Did build and `verify-pages-build.sh` run after adding it? Dynamic ids intentionally use `404.html`. |
| Live page unchanged | Compare cache-busted URL with `git ls-remote origin refs/heads/gh-pages`; confirm workflow/manual push completed; GitHub Pages build may lag briefly. |
| Console shows API 404s on static Pages | Ensure `isDemo`/`backendReachable` gating is applied to any new query; demo adapter should handle only supported endpoints. |
| Beta form opens an email draft | Expected: `REACT_APP_EAAS_API_URL` is not configured or intake API is unreachable on static hosting. |
| Pages workflow fails before publish | Inspect the build and `Verify composite site` steps; the deploy step only runs after both pass. |
