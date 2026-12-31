#!/usr/bin/env python3
"""Reproducible RivicQ scanner benchmark over pinned open-source corpora.

Downloads archives listed in benchmarks/corpora.json, verifies SHA-256, extracts
them under .cache/oss-benchmark/, runs the compiled bin/rivicq scanner, and
writes both a machine-readable JSON record and a Markdown report with provenance.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import platform
import shutil
import statistics
import subprocess
import sys
import tarfile
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "benchmarks" / "corpora.json"
CACHE_DIR = ROOT / ".cache" / "oss-benchmark"
BIN = ROOT / "bin" / "rivicq"


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def download(url: str, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "rivicq-oss-benchmark/1.0"})
    with urllib.request.urlopen(req, timeout=120) as response, dest.open("wb") as out:
        shutil.copyfileobj(response, out)


def safe_extract(archive: Path, dest: Path) -> None:
    if dest.exists():
        shutil.rmtree(dest)
    dest.mkdir(parents=True, exist_ok=True)
    with tarfile.open(archive, "r:gz") as tar:
        for member in tar.getmembers():
            target = (dest / member.name).resolve()
            if not str(target).startswith(str(dest.resolve()) + os.sep) and target != dest.resolve():
                raise RuntimeError(f"unsafe tar member: {member.name}")
        tar.extractall(dest, filter="data")


def ensure_corpus(corpus: dict[str, Any]) -> tuple[Path, Path]:
    name = corpus["name"]
    archive = CACHE_DIR / f"{name}.tar.gz"
    if not archive.exists():
        print(f"downloading {name} from {corpus['url']}", file=sys.stderr)
        download(corpus["url"], archive)
    actual = sha256_file(archive)
    if actual != corpus["sha256"]:
        raise RuntimeError(
            f"{name}: sha256 mismatch (expected {corpus['sha256']}, got {actual}); "
            "delete the cached archive or update benchmarks/corpora.json"
        )
    source_dir = CACHE_DIR / "extracted" / name
    marker = source_dir / ".rivicq-extracted"
    if not marker.exists():
        safe_extract(archive, source_dir)
        marker.write_text(corpus["commit"] + "\n", encoding="utf-8")
    return source_dir, archive


def scan_once(source_dir: Path, external_tools: bool) -> tuple[dict[str, Any], float]:
    cmd = [
        str(BIN),
        "scan",
        str(source_dir),
        "--format",
        "json",
        "--fail-on",
        "NONE",
        "--include-fixtures",
    ]
    env = os.environ.copy()
    if not external_tools:
        env["RIVICQ_EXTERNAL_TOOLS"] = "0"
    started = time.perf_counter()
    proc = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, env=env)
    elapsed = time.perf_counter() - started
    text = proc.stdout.strip()
    start = text.find("{")
    if proc.returncode != 0 and start < 0:
        raise RuntimeError(f"scan failed for {source_dir}: {proc.stderr[-500:]}")
    if start < 0:
        raise RuntimeError(f"scan produced no JSON for {source_dir}: {text[:200]}")
    try:
        report = json.loads(text[start:])
    except json.JSONDecodeError as exc:
        raise RuntimeError(f"scan JSON invalid for {source_dir}: {exc}") from exc
    return report, elapsed


def summarize(report: dict[str, Any]) -> dict[str, Any]:
    summary = report.get("summary") or {}
    findings = report.get("findings") or []
    gate = report.get("gate") or {}
    return {
        "findings": len(findings) if isinstance(findings, list) else 0,
        "gate": gate.get("decision") if isinstance(gate, dict) else str(gate),
        "sast": summary.get("sast"),
        "secrets": summary.get("secrets"),
        "sca": summary.get("sca"),
        "sbom": summary.get("sbom"),
        "cbom": summary.get("cbom"),
        "iac": summary.get("iac"),
        "container": summary.get("container"),
        "compliance": summary.get("compliance"),
        "critical": summary.get("critical", 0),
        "high": summary.get("high", 0),
        "medium": summary.get("medium", 0),
        "low": summary.get("low", 0),
        "crypto_assets": summary.get("crypto_assets", 0),
    }


def render_markdown(record: dict[str, Any]) -> str:
    lines = [
        "# Open-Source Scanner Benchmark Results",
        "",
        f"Generated: {record['generated_at']}",
        "",
        "Method: `bin/rivicq scan <corpus> --format json --fail-on NONE --include-fixtures`,",
        f"{record['repeat']} timed runs per corpus, external PATH tools "
        f"({'enabled' if record['external_tools'] else 'disabled via RIVICQ_EXTERNAL_TOOLS=0'}).",
        "Every corpus is downloaded from `codeload.github.com` at a pinned commit and verified by SHA-256",
        "before scanning. The engine is deterministic on the same tree; timings vary by host load.",
        "",
        "| Corpus | Ref | Commit | License | Files | Size (MB) | SHA-256 (prefix) |",
        "|---|---|---|---|---:|---:|---|",
    ]
    for item in record["corpora"]:
        lines.append(
            f"| {item['name']} | `{item['ref']}` | `{item['commit'][:12]}` | {item['license']} | "
            f"{item['files']} | {item['bytes'] / 1_000_000:.1f} | `{item['sha256'][:16]}…` |"
        )
    lines += [
        "",
        "| Corpus | Median (s) | Runs (s) | Findings | Crypto assets | Crit/High/Med/Low | Gate |",
        "|---|---:|---|---:|---:|---|---|",
    ]
    for item in record["corpora"]:
        stats = item["result"]
        runs = ", ".join(f"{value:.2f}" for value in stats["wall_seconds"])
        lines.append(
            f"| {item['name']} | {stats['median_seconds']:.2f} | {runs} | {stats['findings']} | "
            f"{stats['crypto_assets']} | {stats['critical']}/{stats['high']}/{stats['medium']}/{stats['low']} | "
            f"{stats['gate']} |"
        )
    total_findings = sum(i["result"]["findings"] for i in record["corpora"])
    total_seconds = sum(i["result"]["median_seconds"] for i in record["corpora"])
    lines += [
        "",
        f"Totals across {len(record['corpora'])} corpora: {total_findings} findings, "
        f"{total_seconds:.2f}s median sum, {record['environment']['go_version']}, Python "
        f"{record['environment']['python']}.",
        "",
        "## Reading these results",
        "",
        "- These are **throughput and inventory** measurements on real open-source trees, not accuracy claims.",
        "  Findings are unlabelled scanner output; no ground-truth precision/recall is implied.",
        "- Some findings are expected in crypto libraries (legacy algorithms in test vectors, sample keys in tests)",
        "  and are reported as-is by the scanner; the gate decision is recorded verbatim.",
        "- `cc0`/`BSD`/`Apache-2.0` licences belong to the upstream corpora; archives are not committed to this repository.",
        "",
        "## Reproduce",
        "",
        "```bash",
        "make build-rivicq",
        "python3 scripts/run_oss_benchmark.py",
        "```",
        "",
    ]
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repeat", type=int, default=3)
    parser.add_argument("--external-tools", action="store_true", help="Do not set RIVICQ_EXTERNAL_TOOLS=0")
    parser.add_argument("--json", default="benchmarks/results/oss-benchmark.json")
    parser.add_argument("--markdown", default="docs/engineering/BENCHMARK_RESULTS.md")
    args = parser.parse_args()

    if not BIN.exists():
        print("bin/rivicq is missing — run `make build-rivicq` first", file=sys.stderr)
        return 2
    if args.repeat < 1:
        print("--repeat must be >= 1", file=sys.stderr)
        return 2

    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    corpora: list[dict[str, Any]] = []
    for corpus in manifest["corpora"]:
        source_dir, archive = ensure_corpus(corpus)
        files = sum(1 for path in source_dir.rglob("*") if path.is_file())
        size_bytes = sum(path.stat().st_size for path in source_dir.rglob("*") if path.is_file())
        print(f"scanning {corpus['name']} ({files} files)…", file=sys.stderr)
        wall_seconds: list[float] = []
        last_summary: dict[str, Any] = {}
        for _ in range(args.repeat):
            report, elapsed = scan_once(source_dir, args.external_tools)
            wall_seconds.append(round(elapsed, 3))
            last_summary = summarize(report)
        entry = dict(corpus)
        entry.update(
            {
                "archive_bytes": archive.stat().st_size,
                "files": files,
                "bytes": size_bytes,
                "result": {
                    **last_summary,
                    "wall_seconds": wall_seconds,
                    "median_seconds": round(statistics.median(wall_seconds), 3),
                    "min_seconds": min(wall_seconds),
                    "max_seconds": max(wall_seconds),
                    "findings_per_second": round(
                        last_summary.get("findings", 0) / statistics.median(wall_seconds), 1
                    )
                    if statistics.median(wall_seconds) > 0
                    else 0,
                },
            }
        )
        corpora.append(entry)

    go_version = subprocess.run(["go", "version"], capture_output=True, text=True).stdout.strip()
    record = {
        "schema": "rivicq.oss-benchmark/v1",
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "command": "python3 scripts/run_oss_benchmark.py"
        + (" --external-tools" if args.external_tools else "")
        + f" --repeat {args.repeat}",
        "repeat": args.repeat,
        "external_tools": bool(args.external_tools),
        "environment": {
            "go_version": go_version,
            "python": platform.python_version(),
            "platform": platform.platform(),
            "scanner_binary_sha256": sha256_file(BIN),
        },
        "corpora": corpora,
    }

    json_path = ROOT / args.json
    json_path.parent.mkdir(parents=True, exist_ok=True)
    json_path.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")

    md_path = ROOT / args.markdown
    md_path.parent.mkdir(parents=True, exist_ok=True)
    md_path.write_text(render_markdown(record), encoding="utf-8")

    for entry in corpora:
        stats = entry["result"]
        print(
            f"{entry['name']}: median={stats['median_seconds']}s findings={stats['findings']} "
            f"crypto_assets={stats['crypto_assets']} gate={stats['gate']}"
        )
    print(f"wrote {json_path.relative_to(ROOT)} and {md_path.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
