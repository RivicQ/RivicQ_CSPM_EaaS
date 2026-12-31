#!/usr/bin/env python3
"""Helpers for .github/workflows/bob-ci.yml.

  bob_ci.py check                     validate the committed IBM Bob settings
  bob_ci.py comment < RESULT > OUT    turn `bob run --format json` output into
                                      a pull request comment

`comment` reads BOB_REVIEW_MARKER, BOB_API_KEY, HEAD_SHA and DIFF_TRUNCATED from
the environment. It fails instead of posting anything it cannot recognize as a
finished review: Bob Shell 2.2.0 can report "success" and return its own system
prompt when it never reached IBM's service.
"""
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MODEL_CONFIG = ROOT / "deploy/ibm-bob/model-config.yaml"
MCP_CONFIG = ROOT / ".bob/mcp.json"
COMMENT_TAG = "<!-- ibm-bob-review -->"
MAX_COMMENT = 60000  # GitHub's limit is 65536 characters.

PROVIDERS = ("bedrock", "bedrock_mantle", "vertex", "openai_compatible")
SECRET_FIELDS = {"access_key_id", "secret_access_key", "bearer_token", "credentials", "api_key", "ca_cert_pem"}
REQUIRED_MODELS = {"premium-ide", "security", "background"}
BLOCKED_TOOLS = {"merge_pull_request", "delete_file", "delete_repository", "create_repository", "fork_repository"}


def _secret_fields(node, path=""):
    if isinstance(node, dict):
        for key, value in node.items():
            here = f"{path}.{key}" if path else str(key)
            if key in SECRET_FIELDS:
                yield here, value
            else:
                yield from _secret_fields(value, here)
    elif isinstance(node, list):
        for i, value in enumerate(node):
            yield from _secret_fields(value, f"{path}[{i}]")


def check_model_config(config):
    errors = []
    for path, value in _secret_fields(config):
        if not re.fullmatch(r"env\.[A-Z][A-Z0-9_]*", str(value)):
            errors.append(f"{path} must be a reference such as env.NAME, not a value")
    models = config.get("models") or []
    names = [m.get("model_name") for m in models]
    if len(names) != len(set(names)):
        errors.append("model_name values must be unique")
    missing = REQUIRED_MODELS - set(names)
    if missing:
        errors.append(f"missing required models: {', '.join(sorted(missing))}")
    core = set()
    for m in models:
        used = [p for p in PROVIDERS if p in m]
        if len(used) != 1:
            errors.append(f"{m.get('model_name')} needs exactly one provider, found {used or 'none'}")
        else:
            core.add((used[0], m[used[0]].get("model")))
        if not m.get("model_info"):
            errors.append(f"{m.get('model_name')} has no model_info")
    if len(core) > 1:
        errors.append("IBM supports one core model at a time, but several are active")
    for r in config.get("routers") or [{}]:
        default = (r.get("static") or {}).get("default_model")
        if default not in names:
            errors.append(f"router default_model {default!r} is not a configured model")
    return errors


def check_mcp_config(config):
    errors = []
    for name, server in (config.get("mcpServers") or {}).items():
        for group in ("headers", "env"):
            for key, value in (server.get(group) or {}).items():
                if re.search(r"authorization|token|key|secret|password", key, re.I) and not re.fullmatch(
                    r"(Bearer )?\$\{env:[A-Z][A-Z0-9_]*\}", str(value)
                ):
                    errors.append(f"{name}.{group}.{key} must use ${{env:NAME}}, not a value")
        if name == "github":
            tools = {t.strip() for t in (server.get("headers") or {}).get("X-MCP-Tools", "").split(",") if t.strip()}
            if not tools:
                errors.append("github must list its tools in X-MCP-Tools; without it Bob gets GitHub's default set")
            if tools & BLOCKED_TOOLS:
                errors.append(f"github must not offer: {', '.join(sorted(tools & BLOCKED_TOOLS))}")
            extra = set(server.get("alwaysAllow") or []) - tools
            if extra:
                errors.append(f"github alwaysAllow names tools that are not offered: {', '.join(sorted(extra))}")
    return errors


def build_comment(raw, marker, api_key="", head_sha="", truncated=False):
    result = None
    for line in raw.splitlines():
        try:
            item = json.loads(line)
        except ValueError:
            continue
        if isinstance(item, dict) and item.get("type") == "result":
            result = item
    if result is None:
        raise ValueError("Bob returned no result")
    if result.get("status") != "success":
        raise ValueError(f"Bob stopped with status {result.get('status')!r}")
    text = str(result.get("last_message") or "").strip()
    lines = text.splitlines()
    if not marker or not lines or lines[-1].strip().strip("`") != marker:
        raise ValueError("Bob did not finish the review")
    if "<role_definition>" in text:
        raise ValueError("Bob returned its system prompt instead of a review")
    body = "\n".join(lines[:-1]).strip()
    if not body:
        raise ValueError("Bob returned an empty review")
    if api_key and api_key in body:
        raise ValueError("the review contains the Bob API key; rotate the key")
    # Do not let the review notify people or forge the tag that finds this comment.
    body = re.sub(r"@(?=[A-Za-z0-9])", "@\u200b", body).replace("<!--", "&lt;!--")
    if len(body) > MAX_COMMENT:
        body = body[:MAX_COMMENT] + "\n\n_The review was cut because it is too long for one comment._"
    notes = [f"Reviewed commit {head_sha[:12]}." if head_sha else "", "AI review: check each point before acting on it."]
    if truncated:
        notes.append("**The change was too large, so only the first part was reviewed.**")
    return f"{COMMENT_TAG}\n### IBM Bob review\n\n{body}\n\n---\n{' '.join(n for n in notes if n)}\n"


def main(argv):
    if argv[1:] == ["check"]:
        import yaml

        errors = [f"{MODEL_CONFIG.relative_to(ROOT)}: {e}" for e in check_model_config(yaml.safe_load(MODEL_CONFIG.read_text()))]
        errors += [f"{MCP_CONFIG.relative_to(ROOT)}: {e}" for e in check_mcp_config(json.loads(MCP_CONFIG.read_text()))]
        for e in errors:
            print(f"::error::{e}")
        if not errors:
            print("IBM Bob settings are valid.")
        return 1 if errors else 0
    if argv[1:] == ["comment"]:
        try:
            comment = build_comment(
                sys.stdin.buffer.read().decode("utf-8", "replace"),
                os.environ.get("BOB_REVIEW_MARKER", ""),
                os.environ.get("BOB_API_KEY", ""),
                os.environ.get("HEAD_SHA", ""),
                os.environ.get("DIFF_TRUNCATED") == "true",
            )
        except ValueError as e:
            print(f"::error::{e}", file=sys.stderr)
            return 1
        sys.stdout.buffer.write(comment.encode("utf-8"))
        return 0
    print(__doc__, file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
