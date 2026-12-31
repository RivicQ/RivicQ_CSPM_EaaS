#!/usr/bin/env bash
# Create an isolated Python environment with pinned Qiskit + Qiskit Aer.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

PY="${RIVICQ_PYTHON:-}"
if [ -z "$PY" ]; then
  for candidate in python3.13 python3.12 python3.11 python3.10; do
    if command -v "$candidate" >/dev/null 2>&1; then
      PY="$candidate"
      break
    fi
  done
fi

if [ -z "$PY" ]; then
  echo "RivicQ quantum setup: Python 3.10+ is required (set RIVICQ_PYTHON to override)." >&2
  exit 1
fi

"$PY" - <<'EOF'
import sys
if sys.version_info < (3, 10):
    raise SystemExit("RivicQ quantum setup: Python 3.10+ is required; found %s" % sys.version.split()[0])
EOF

if [ ! -x .venv/bin/python ]; then
  "$PY" -m venv .venv
fi

.venv/bin/python -m pip install --quiet --upgrade pip
.venv/bin/python -m pip install --quiet -r sdk/python/requirements.txt
.venv/bin/python -m pip install --quiet -e sdk/python

.venv/bin/python - <<'EOF'
import sys
import qiskit
import qiskit_aer

print(f"python {sys.version.split()[0]}")
print(f"qiskit {qiskit.__version__}")
print(f"qiskit-aer {qiskit_aer.__version__}")
EOF
