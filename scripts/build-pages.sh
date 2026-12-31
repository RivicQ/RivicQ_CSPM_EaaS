#!/usr/bin/env bash
#
# build-pages.sh — produce the complete static site in web/build/.
#
# This is the single source of truth for the composite Pages build. It mirrors
# .github/workflows/pages.yml (GitHub Pages) and is also used by the Cloudflare
# Pages pipeline (.github/workflows/cloudflare-pages.yml) so both hosts serve
# byte-identical output.
#
# Composite layout produced in web/build/:
#   /            React SaaS app (SPA, 404.html fallback)
#   /pilot/      Pilot gate, onboarding, acceptance, and capability manifest
#   /api/        ReDoc HTML from docs/openapi.yaml
#   /fabric/     RivicQ Graph (Vite build)
#   /docs/       Horizon docs (hand-authored HTML + markdown)
#   /marketing/  Static marketing site
#   /media/      Brand/media assets
#   /archify/    Diagram site + diagrams (two-level, preserves ../diagrams)
#   /nexus/      Bookmark redirect to /fabric/
#
# Usage:  bash scripts/build-pages.sh
# Env:    REACT_APP_EDITION (default "community"), REACT_APP_API_URL,
#         REACT_APP_SUPABASE_URL, REACT_APP_SUPABASE_PUBLISHABLE_KEY
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

REACT_APP_EDITION="${REACT_APP_EDITION:-community}"
GENERATE_SOURCEMAP="${GENERATE_SOURCEMAP:-false}"
export REACT_APP_EDITION GENERATE_SOURCEMAP

echo "==> Building React app (web/)"
( cd web && npm ci --no-audit --no-fund --prefer-offline && npm run build )

echo "==> Generating API docs (ReDoc)"
mkdir -p web/build/api
npx --yes redoc-cli@0.13.21 bundle docs/openapi.yaml -o web/build/api/index.html

echo "==> SPA fallback (404.html)"
cp web/build/index.html web/build/404.html

echo "==> Direct SPA route entries (HTTP 200 on GitHub Pages deep links)"
for route in pricing beta request-demo contact maps dashboard login register demo enterprise \
  product product/cspm cbom pqc security ibm; do
  mkdir -p "web/build/${route}"
  cp web/build/index.html "web/build/${route}/index.html"
done

echo "==> Building RivicQ Graph (fabric/)"
( cd fabric && npm ci --no-audit --no-fund --prefer-offline && npm run build )

echo "==> Publishing Graph + redirects"
mkdir -p web/build/fabric web/build/docs web/build/nexus web/build/pilot
cp -r fabric/dist/. web/build/fabric/
cp web/build/fabric/index.html web/build/fabric/404.html
cp docs/pilot.html web/build/pilot/index.html
cp docs/pilot.html web/build/pilot/404.html
printf '%s\n' '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/RivicQ_CSPM_EaaS/fabric/"><link rel="canonical" href="/RivicQ_CSPM_EaaS/fabric/"><title>Moved</title><p>This demo moved to <a href="/RivicQ_CSPM_EaaS/fabric/">RivicQ Graph</a>.</p>' > web/build/nexus/index.html
cp web/build/nexus/index.html web/build/nexus/404.html

echo "==> Publishing docs + SDK + legal markdown"
mkdir -p web/build/docs/sdks web/build/docs/ux web/build/docs/assets
cp docs/FABRIC.md docs/GRAPH.md web/build/docs/
cp docs/quantum-sdk.md docs/plugin-development.md docs/security-intelligence.md docs/README.md \
   docs/KNOWN_LIMITATIONS.md docs/INTEGRATIONS.md docs/LAUNCH_CHECKLIST.md docs/PRODUCT_STATUS.md \
   docs/PLATFORM.md docs/DESIGN_SYSTEM.md docs/CORE_ENGINE.md docs/ENGINEERING_AUDIT.md \
   docs/OPS_RUNBOOK.md docs/ROADMAP.md docs/QISKIT_PIPELINE.md docs/ARCHITECTURE.md \
   docs/CLIENT_ARCHITECTURE.md docs/BOM_FRAMEWORK.md docs/UX_DESIGN.md docs/CONTACT.md \
   docs/PQC_MIGRATION.md docs/editions.md docs/RENDER.md \
   docs/IMPLEMENTATION_STATUS.md docs/DEMO_RUNBOOK.md docs/PILOT_ACCEPTANCE_CRITERIA.md \
   docs/PILOT_READINESS.md docs/PILOT_ONBOARDING.md docs/CAPABILITIES.yaml \
   docs/PRODUCTION_READINESS.md docs/SECURITY_FINDINGS.md \
   docs/PRD.md docs/BRD.md docs/SRD.md docs/TRD.md docs/FIRMWARE_ANALYSIS.md \
   docs/CLIENT_DEMO_VERIFICATION.md \
   docs/ALPHA_BETA_TEST_REPORT.md docs/API_GUIDE.md docs/EAAS_*.md \
   docs/PRD_TRACEABILITY_MATRIX.md web/build/docs/
cp docs/CAPABILITIES.yaml web/build/capabilities.yaml
cp docs/ux/*.md web/build/docs/ux/ 2>/dev/null || true
cp docs/contact.html docs/index.html web/build/docs/
# Cloudflare's script-src allows only first-party scripts. Bundle the parser
# already installed by npm ci from web/package-lock.json, with its license.
cp web/node_modules/marked/lib/marked.umd.js web/build/docs/assets/marked.umd.js
cp web/node_modules/marked/LICENSE.md web/build/docs/assets/marked-LICENSE.md
python3 - <<'PY'
from pathlib import Path
reader = Path("docs/read.html").read_text(encoding="utf-8")
cdn = 'src="https://cdn.jsdelivr.net/npm/marked@15.0.7/marked.min.js"'
if reader.count(cdn) != 1:
    raise SystemExit("Expected one Marked script reference in the docs source")
reader = reader.replace(cdn, 'src="assets/marked.umd.js"')
Path("web/build/docs/read.html").write_text(reader, encoding="utf-8")
PY
cp docs/assets/horizon-docs.css docs/assets/theme.js docs/assets/rivicq-mark.svg docs/assets/rivicq-mark.png \
   docs/assets/purify.min.js docs/assets/DOMPurify-LICENSE.txt web/build/docs/assets/
cp DATASETS.md LEGAL.md PRIVACY.md TRADEMARKS.md NOTICE CONTRIBUTING.md SECURITY.md web/build/docs/
cp docs/sdks/README.md docs/sdks/rust.md docs/sdks/python.md docs/sdks/typescript.md \
   docs/sdks/java.md docs/sdks/dotnet.md web/build/docs/sdks/

echo "==> Publishing media + marketing"
mkdir -p web/build/media web/build/marketing
cp -r media/. web/build/media/
cp -r marketing/. web/build/marketing/
cp media/rivicq-console-animation.html web/build/animation.html
cp media/rivicq-console-animation.html web/build/marketing/animation.html

echo "==> Publishing archify diagram site"
mkdir -p web/build/archify/site web/build/archify/diagrams
cp -r archify/site/. web/build/archify/site/
cp -r archify/diagrams/. web/build/archify/diagrams/

echo "==> Installing Cloudflare Pages host config (_headers, _redirects)"
cp cloudflare/_headers web/build/_headers
cp cloudflare/_redirects web/build/_redirects
touch web/build/.nojekyll

echo "==> Verifying composite site"
bash scripts/verify-pages-build.sh

echo "==> Done. Output: web/build/"
