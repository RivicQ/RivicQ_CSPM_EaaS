#!/usr/bin/env bash
# Fill empty local-development credentials in .env without shipping secrets.
# Existing non-empty values are never overwritten.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${1:-$ROOT/.env}"

if [[ ! -f "$ENV_FILE" ]]; then
  cp "$ROOT/.env.example" "$ENV_FILE"
fi

python3 - "$ENV_FILE" <<'PY'
import re
import secrets
import sys
from pathlib import Path

path = Path(sys.argv[1])
text = path.read_text()
generated = []

def ensure(key, value):
    global text
    pattern = re.compile(rf"^{re.escape(key)}=(.*)$", re.MULTILINE)
    match = pattern.search(text)
    if match and match.group(1).strip():
        return
    if match:
        text = text[: match.start(1)] + value + text[match.end(1):]
    else:
        if text and not text.endswith("\n"):
            text += "\n"
        text += f"{key}={value}\n"
    generated.append(key)

ensure("JWT_SECRET", secrets.token_hex(48))
ensure("AUTH_BOOTSTRAP_EMAIL", "dev-admin@example.com")
ensure("AUTH_BOOTSTRAP_PASSWORD", secrets.token_hex(16) + "-Aa9!")

path.write_text(text)

if generated:
    print(f"Generated local-dev credentials in {path}:")
    for key in ("AUTH_BOOTSTRAP_EMAIL", "AUTH_BOOTSTRAP_PASSWORD"):
        value = re.search(rf"^{re.escape(key)}=(.*)$", text, re.MULTILINE)
        if value:
            print(f"  {key}={value.group(1)}")
    print("These are local-only values; production must use operator-owned credentials.")
PY
