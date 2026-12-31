#!/usr/bin/env python3
"""Run the RivicQ quantum research benchmark and write a reproducible JSON record."""
from __future__ import annotations

import argparse
import json
import platform
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "sdk" / "python"))

from rivicq_qiskit.agility import assess_agility, validate_cbom  # noqa: E402
from rivicq_qiskit.experiments import run_all_experiments  # noqa: E402


DEMO_FINDINGS = [
    {"algorithm": "RSA-2048", "key_length": 2048, "scanner": "tls"},
    {"algorithm": "ECDSA-P256", "key_length": 256, "scanner": "tls"},
    {"algorithm": "AES-128", "key_length": 128, "scanner": "http"},
    {"algorithm": "AES-256", "key_length": 256, "scanner": "http"},
    {"algorithm": "SHA-256", "key_length": 256, "scanner": "sbom"},
    {"algorithm": "ML-KEM-768", "scanner": "sbom"},
]

DEMO_CBOM = {
    "bomFormat": "CycloneDX",
    "specVersion": "1.6",
    "components": [
        {
            "type": "cryptographic-asset",
            "name": "RSA-2048",
            "cryptoProperties": {
                "assetType": "algorithm",
                "algorithmProperties": {"algorithm": "RSA"},
            },
        },
        {
            "type": "cryptographic-asset",
            "name": "ML-KEM-768",
            "cryptoProperties": {
                "assetType": "algorithm",
                "algorithmProperties": {"algorithm": "ML-KEM"},
            },
        },
    ],
}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--shots", type=int, default=2048)
    parser.add_argument("--seed", type=int, default=7)
    parser.add_argument(
        "--output",
        default="docs/engineering/quantum-benchmark.json",
        help="Path for the JSON benchmark record (relative to repo root)",
    )
    args = parser.parse_args()

    experiments = run_all_experiments(shots=args.shots, seed=args.seed)
    agility = assess_agility(DEMO_FINDINGS)
    cbom = validate_cbom(DEMO_CBOM)

    record: dict[str, Any] = {
        "engine": "rivicq-quantum-benchmark",
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "environment": {
            "python": platform.python_version(),
            "platform": platform.platform(),
            "qiskit": experiments["versions"]["qiskit"],
            "qiskit_aer": experiments["versions"]["qiskit_aer"],
        },
        "command": f"python scripts/quantum_benchmark.py --shots {args.shots} --seed {args.seed}",
        "note": experiments["note"],
        "experiments": experiments,
        "agility_demo": agility,
        "cbom_validation_demo": cbom,
        "passed": bool(experiments["all_passed"] and agility["summary"]["unique_algorithms"] == 6 and cbom["valid"]),
    }

    output = Path(args.output)
    if not output.is_absolute():
        output = ROOT / output
    output = output.resolve()
    if not output.is_relative_to(ROOT.resolve()):
        raise SystemExit("--output must stay inside the repository")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(record, indent=2, sort_keys=True) + "\n", encoding="utf-8")

    print(f"wrote {output.relative_to(ROOT.resolve())}")
    for result in experiments["results"]:
        print(f"{result['name']}: passed={result.get('passed')} counts={result.get('counts')}")
    print(f"agility_score={agility['agility_score']} waves={len(agility['waves'])}")
    print(f"cbom_valid={cbom['valid']} summary={cbom['summary']}")
    print(f"passed={record['passed']}")
    return 0 if record["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
