"""Crypto-agility migration planning and CycloneDX CBOM validation.

Deterministic planning aids derived from the same local Shor/Grover/NIST PQC
taxonomy used by the Go profile. Not a certification or a hardware run.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any, Iterable

from .pipeline import (
    ATTACK_GROVER,
    ATTACK_NONE,
    ATTACK_PQC,
    ATTACK_SHOR,
    classify,
)

NOTE = (
    "Deterministic crypto-agility planning aid using the local Qiskit-aligned "
    "taxonomy. Not a certification and not an IBM Quantum hardware result."
)

WAVE_NAMES = {
    0: "Discover",
    1: "Contain broken classical cryptography",
    2: "Migrate Shor-vulnerable public-key cryptography",
    3: "Strengthen symmetric/hash margin",
    4: "Maintain PQC-ready and Grover-safe primitives",
}


def _wave_for(attack_class: str, family: str, quantum_safe: bool) -> tuple[int, str]:
    if family == "broken_classical":
        return 1, "P0"
    if attack_class == ATTACK_SHOR:
        return 2, "P0"
    if attack_class == ATTACK_GROVER and not quantum_safe:
        return 3, "P1"
    if attack_class in (ATTACK_GROVER, ATTACK_PQC):
        return 4, "P3"
    return 0, "P2"


def assess_agility(findings: Iterable[dict[str, Any]]) -> dict[str, Any]:
    """Group findings into migration waves and compute a quantum-safe share."""
    waves: dict[int, dict[str, Any]] = {}
    seen: set[str] = set()
    counts = {
        "unique_algorithms": 0,
        "shor_vulnerable": 0,
        "broken_classical": 0,
        "grover_marginal": 0,
        "pqc_ready": 0,
        "quantum_safe": 0,
        "unclassified": 0,
    }
    dependencies: list[str] = []

    for item in findings:
        algorithm = str(item.get("algorithm") or "").strip()
        if not algorithm:
            continue
        key = algorithm.upper()
        if key in seen:
            continue
        seen.add(key)

        score = classify(algorithm, int(item.get("key_length") or 0))
        counts["unique_algorithms"] += 1
        if score.qiskit_family == "broken_classical":
            counts["broken_classical"] += 1
        if score.attack_class == ATTACK_SHOR:
            counts["shor_vulnerable"] += 1
        if (
            score.attack_class == ATTACK_GROVER
            and not score.quantum_safe
            and score.qiskit_family != "broken_classical"
        ):
            counts["grover_marginal"] += 1
        if score.attack_class == ATTACK_GROVER and score.quantum_safe:
            counts["quantum_safe"] += 1
        if score.attack_class == ATTACK_PQC:
            counts["pqc_ready"] += 1
            counts["quantum_safe"] += 1
        if score.attack_class == ATTACK_NONE:
            counts["unclassified"] += 1

        wave_no, priority = _wave_for(score.attack_class, score.qiskit_family, score.quantum_safe)
        wave = waves.setdefault(
            wave_no,
            {
                "wave": wave_no,
                "name": WAVE_NAMES.get(wave_no, "Other"),
                "rationale": "",
                "items": [],
                "dependencies": [],
                "priority": priority,
            },
        )
        if not wave["rationale"]:
            wave["rationale"] = {
                0: "Algorithms without an automated mapping; classify manually before planning.",
                1: "Broken against classical attackers today; do not wait for quantum migration.",
                2: "Public-key primitives exposed to Shor's algorithm and harvest-now-decrypt-later risk.",
                3: "Symmetric/hash primitives below the preferred quantum security margin.",
                4: "Already PQC or Grover-safe at the recorded key size; monitor and evidence.",
            }.get(wave_no, "")
        dependency = ""
        if wave_no in (1, 2, 3, 4) and score.migration:
            dependency = score.migration
            if dependency and dependency not in wave["dependencies"]:
                wave["dependencies"].append(dependency)
            if dependency and dependency not in dependencies:
                dependencies.append(dependency)
        wave["items"].append(
            {
                "algorithm": algorithm,
                "attack_class": score.attack_class,
                "quantum_safe": score.quantum_safe,
                "action": score.migration or score.note,
            }
        )

    ordered = [waves[k] for k in sorted(waves)]
    share = counts["quantum_safe"] / counts["unique_algorithms"] if counts["unique_algorithms"] else 0.0
    return {
        "engine": "rivicq-qiskit-agility",
        "note": NOTE,
        "summary": counts,
        "agility_score": round(share * 100),
        "waves": ordered,
        "dependencies": dependencies,
        "unsupported": [w["name"] for w in ordered if w["wave"] == 0],
    }


def validate_cbom(payload: Any) -> dict[str, Any]:
    """Validate the CycloneDX CBOM envelope and summarise cryptographic assets."""
    errors: list[str] = []
    warnings: list[str] = []
    if not isinstance(payload, dict):
        return {
            "valid": False,
            "errors": ["CBOM payload must be a JSON object"],
            "warnings": [],
            "summary": {},
        }

    if payload.get("bomFormat") != "CycloneDX":
        errors.append("bomFormat must be 'CycloneDX'")
    spec_version = str(payload.get("specVersion") or "")
    if not spec_version:
        errors.append("specVersion is required")
    elif not spec_version.startswith(("1.6", "1.7")):
        warnings.append(
            f"specVersion {spec_version!r} is below 1.6; cryptographic-asset support was added in CycloneDX 1.6"
        )

    components = payload.get("components")
    if not isinstance(components, list):
        errors.append("components must be a list")
        components = []

    algorithms: dict[str, int] = {}
    crypto_components = 0
    vulnerable = 0
    pqc_ready = 0
    for index, component in enumerate(components):
        if not isinstance(component, dict):
            errors.append(f"components[{index}] must be an object")
            continue
        props = component.get("cryptoProperties")
        if not isinstance(props, dict):
            warnings.append(
                f"components[{index}] ({component.get('name', 'unnamed')}) has no cryptoProperties"
            )
            continue
        crypto_components += 1
        alg_props = props.get("algorithmProperties")
        algorithm_name = ""
        if isinstance(alg_props, dict):
            algorithm_name = str(alg_props.get("algorithm") or "")
        algorithm_name = algorithm_name or str(component.get("name") or "unknown")
        algorithms[algorithm_name] = algorithms.get(algorithm_name, 0) + 1
        classified = classify(algorithm_name)
        if classified.attack_class == ATTACK_SHOR or classified.qiskit_family == "broken_classical":
            vulnerable += 1
        if classified.attack_class == ATTACK_PQC:
            pqc_ready += 1

    return {
        "valid": not errors,
        "errors": errors,
        "warnings": warnings,
        "spec_version": spec_version or None,
        "summary": {
            "components": len(components),
            "crypto_components": crypto_components,
            "algorithms": algorithms,
            "quantum_vulnerable": vulnerable,
            "pqc_ready": pqc_ready,
        },
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="RivicQ crypto-agility plan or CycloneDX CBOM validation"
    )
    parser.add_argument("report", nargs="?", default="-", help="JSON report path, or - for stdin")
    parser.add_argument("--cbom", action="store_true", help="Validate a CycloneDX CBOM document")
    args = parser.parse_args(argv)

    raw = sys.stdin.read() if args.report == "-" else Path(args.report).read_text(encoding="utf-8")
    payload = json.loads(raw)

    if args.cbom:
        output = validate_cbom(payload)
    else:
        from .analyse import extract_findings

        output = assess_agility(extract_findings(payload))

    json.dump(output, sys.stdout, indent=2)
    sys.stdout.write("\n")
    return 0 if (not args.cbom or output.get("valid")) else 1


if __name__ == "__main__":
    raise SystemExit(main())
