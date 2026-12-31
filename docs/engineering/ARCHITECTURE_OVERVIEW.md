# Architecture overview

RivicQ CSPM is a multi-surface repository: a Go scanner/API core, a React console and public site, static documentation/demo surfaces, and deployment automation that composes them into one GitHub Pages artifact.

## 1. System context

```mermaid
flowchart LR
  U[Browser / operator] --> SPA[React SPA<br/>web/]
  SPA -->|JWT API calls when backendReachable| API[Go API<br/>cmd/server, internal/api]
  SPA -->|static demo adapter| DEMO[In-browser demo<br/>web/src/demo]
  CLI[CLI<br/>cmd/rivicq] --> CORE[Scanning engines<br/>internal/intelligence, cryptoscan, bom]
  API --> CORE
  API --> DB[(PostgreSQL)]
  API --> CONN[Connectors<br/>cloud / Vanta / IBM / GitHub]
  API --> EXT[Optional external scanners<br/>Syft, Trivy, Grype, Gitleaks, OSV]

  GH[GitHub Pages composite<br/>web/build] --> SPA
  GH --> DOCS[docs / pilot / api / archify]
  GH --> MARKET[marketing / fabric / animation]
  GH -. deployed by .-> CI[pages.yml / deploy-gh-pages.sh]
  CI -. builds .-> GH

  EAAS[Standalone EaaS :9091<br/>cmd/eaas] --> EDB[(PostgreSQL target schema)]
```

## 2. Repository layers

| Layer | Paths | Responsibility |
|---|---|---|
| Go command binaries | `cmd/rivicq`, `cmd/server`, `cmd/server/oss`, `cmd/scanner`, `cmd/eaas` | CLI scanning, community/enterprise API servers, standalone EaaS server. |
| Go domain packages | `internal/intelligence`, `internal/cryptoscan`, `internal/bom`, `internal/discovery`, `internal/compliance`, `internal/quantum`, `internal/firmware`, `internal/identity`, `internal/connectors`, `internal/api/...` | Detection, CBOM/SBOM generation, policy/quantum scoring, connectors, HTTP handlers, RBAC and tenancy. |
| React product | `web/src/pages`, `web/src/components`, `web/src/context`, `web/src/services`, `web/src/data`, `web/src/demo` | Public marketing/auth pages, authenticated operations console, domain pages, static-demo adapter, and typed API services. |
| Static surfaces | `docs/`, `docs/engineering/`, `marketing/`, `fabric/`, `archify/`, `pilot/`, `media/` | Documentation, architecture diagrams, labeled graph demo, showcase pages, pilot gate, and embedded media. |
| Build/deploy | `scripts/build-pages.sh`, `scripts/verify-pages-build.sh`, `scripts/deploy-gh-pages.sh`, `.github/workflows/pages.yml` | One reproducible composite artifact used by local builds, GitHub Pages, and Cloudflare Pages. |
| QA and evidence | `tests/`, `web/src/**/*.test.*`, `docs/engineering/`, `benchmarks/`, `fixtures/`, `datasets/` | Unit/integration tests, scan fixtures, benchmarks, and engineering evidence. |

## 3. Runtime modes

### Static GitHub Pages/Cloudflare mode

1. `scripts/build-pages.sh` builds the React app into `web/build/` and copies the static surfaces into their subpaths.
2. A generated `404.html` plus direct `index.html` copies for every route in `scripts/spa-routes.txt` provide SPA deep-link handling.
3. The React app selects its edition and API base URL at build/runtime. When no backend is reachable, authenticated console routes still require a labeled client demo session (`rivicq.demo=1`) and use local/synthetic data.
4. In demo/offline sessions, global and page-level live queries are disabled; the CBOM scan demo adapter answers scan calls in the browser. No `/api/v1/*` requests should leave a static demo session.
5. Public forms remain static-honest: beta/demo requests use an email draft unless an intake API is configured; Stripe checkout is a hosted payment link, not server-side entitlement activation.

### Deployed API mode

1. `cmd/server/oss` or `cmd/server` exposes `/api/v1/*` and serves the built SPA/API routes behind CORS allow-lists.
2. Authentication uses JWT/refresh tokens; enterprise handlers are tenant-scoped and require license entitlements before protected feature routes.
3. PostgreSQL is required in production except explicit local demo overrides. Connector credentials are encrypted at rest by the connector subsystem when configured.

### Standalone EaaS

`cmd/eaas` (`:9091`) is a separate product surface with its own `/api/eaas/v1/*` and `/api/beta/v1/*` routes and sandbox storage. It is not the CSPM scanner or the console API, and no hosted EaaS deployment is implied by this repository.

## 4. Frontend structure

- `App.tsx`: lazy-loaded route table, `RequireAuth`/`RequireRole`/`RequireEnterprise` guards, theme provider, query client, and public/authenticated layouts.
- `components/brand/`: shared public/auth chrome — `SiteHeader`, `SiteFooter`, `PublicShell`, `AuthChrome`, `ArchifySurface`.
- `components/dashboard/`: dashboard panels, charts, inbox hero, provenance/stat primitives.
- `layouts/Layout.tsx`: authenticated console shell, navigation, command palette, and global operations queries (gated on live API availability).
- `hooks/useWorkspaceContext.ts`: assistant workspace snapshot; builds demo context locally when offline/demo, otherwise aggregates live endpoints.
- `services/api.ts`: axios services, auth/session headers, client-demo adapter, and API endpoint wrappers.
- `data/`: public content, plan catalog, enterprise simulation data, demo views, and normalization helpers.
- `config/editions.ts`: edition/API URL logic and compile-time/runtime edition helpers.

## 5. State, data, and trust boundaries

| Boundary | Rule |
|---|---|
| Browser → API | Only when `backendReachable && !isDemo`; token bearer is attached only to the configured API origin/path prefix. |
| Browser → demo data | Clearly labeled synthetic/local data; never presented as live customer or certification data. |
| Client demo adapter | Handles CBOM scan endpoints in-browser; does not handle unrelated API calls (those are gated off). |
| Tenant isolation | Server-side tenant context derived from token, not spoofable `X-Tenant-ID`; enterprise handlers return 404 for cross-tenant resources. |
| Enterprise gates | UI gates plus server-side entitlement checks; UI gating is not a security boundary. |
| Secrets | No service-role or private keys in browser code; publishable Supabase key is public config. Production secrets are environment/CI-only. |
| GitHub Pages | Static artifact only: no database, no server execution, no secret storage. |

## 6. Build and verification pipeline

```text
web npm build
  → scripts/build-pages.sh (copies docs/marketing/fabric/archify/pilot/media; creates route entries + 404.html)
  → scripts/verify-pages-build.sh (content, links, secret/service-role checks, route checks)
  → deploy target (GitHub Pages workflow or scripts/deploy-gh-pages.sh)
```

See [CODEBASE_RESTRUCTURE.md](CODEBASE_RESTRUCTURE.md), [ROUTE_VERIFICATION.md](ROUTE_VERIFICATION.md), and [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).
