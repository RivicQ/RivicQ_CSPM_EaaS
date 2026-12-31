"""Local Qiskit/Aer experiments for RivicQ quantum research.

These circuits are educational simulations on a local Aer simulator. They are
not IBM Quantum hardware runs and they do not attack real cryptography.
"""

from __future__ import annotations

import argparse
import json
import math
from typing import Any

from .pipeline import BACKEND_AER, BACKEND_LOCAL

NOTE = (
    "Local Qiskit Aer simulation for algorithm research and education. "
    "Not IBM Quantum hardware; not an attack on production cryptography."
)


def qiskit_versions() -> dict[str, str | None]:
    versions: dict[str, str | None] = {"qiskit": None, "qiskit_aer": None}
    try:
        import qiskit

        versions["qiskit"] = getattr(qiskit, "__version__", "unknown")
    except Exception:
        pass
    try:
        import qiskit_aer

        versions["qiskit_aer"] = getattr(qiskit_aer, "__version__", "unknown")
    except Exception:
        pass
    return versions


def aer_ready() -> bool:
    v = qiskit_versions()
    return bool(v["qiskit"] and v["qiskit_aer"])


def _unavailable(name: str, exc: Exception) -> dict[str, Any]:
    return {
        "name": name,
        "backend": BACKEND_LOCAL,
        "available": False,
        "error": f"{type(exc).__name__}: {exc}",
        "note": "Install pinned qiskit and qiskit-aer (scripts/quantum-setup.sh) for the local Aer simulator.",
    }


def _run(circuit: Any, shots: int, seed: int) -> dict[str, int]:
    from qiskit_aer import AerSimulator

    simulator = AerSimulator(seed_simulator=seed)
    result = simulator.run(circuit, shots=shots, seed_simulator=seed).result()
    return {str(k): int(v) for k, v in result.get_counts().items()}


def bell_experiment(shots: int = 2048, seed: int = 7) -> dict[str, Any]:
    """Bell pair: measure the expected |00> + |11> correlation."""
    try:
        from qiskit import QuantumCircuit
    except Exception as exc:
        return _unavailable("bell", exc)
    circuit = QuantumCircuit(2, 2)
    circuit.h(0)
    circuit.cx(0, 1)
    circuit.measure([0, 1], [0, 1])
    counts = _run(circuit, shots, seed)
    correlated = counts.get("00", 0) + counts.get("11", 0)
    fraction = correlated / shots if shots else 0.0
    return {
        "name": "bell",
        "backend": BACKEND_AER,
        "available": True,
        "shots": shots,
        "seed": seed,
        "counts": counts,
        "correlated_fraction": round(fraction, 6),
        "expected": "|00> or |11> with probability 1.0",
        "passed": fraction >= 0.99,
    }


def bernstein_vazirani_experiment(
    secret: str = "1011", shots: int = 1024, seed: int = 11
) -> dict[str, Any]:
    """Bernstein-Vazirani: recover a hidden bitstring in one oracle query."""
    if not secret or any(ch not in "01" for ch in secret):
        raise ValueError("secret must be a non-empty binary string")
    try:
        from qiskit import QuantumCircuit
    except Exception as exc:
        return _unavailable("bernstein_vazirani", exc)
    n = len(secret)
    circuit = QuantumCircuit(n + 1, n)
    circuit.x(n)
    circuit.h(n)
    circuit.h(range(n))
    for i, bit in enumerate(reversed(secret)):
        if bit == "1":
            circuit.cx(i, n)
    circuit.h(range(n))
    circuit.measure(range(n), range(n))
    counts = _run(circuit, shots, seed)
    top = max(counts, key=counts.get) if counts else ""
    return {
        "name": "bernstein_vazirani",
        "backend": BACKEND_AER,
        "available": True,
        "secret": secret,
        "shots": shots,
        "seed": seed,
        "counts": counts,
        "recovered": top,
        "recovered_fraction": round(counts.get(secret, 0) / shots, 6) if shots else 0.0,
        "expected": "hidden string with probability 1.0 using a single oracle query",
        "passed": top == secret and counts.get(secret, 0) / shots >= 0.99 if shots else False,
    }


def _phase_mark_all_ones(circuit: Any, n_qubits: int) -> None:
    circuit.h(n_qubits - 1)
    circuit.mcx(list(range(n_qubits - 1)), n_qubits - 1)
    circuit.h(n_qubits - 1)


def grover_experiment(
    n_qubits: int = 3, target: str = "101", shots: int = 2048, seed: int = 13
) -> dict[str, Any]:
    """One Grover iteration on a small register: amplitude amplification demo."""
    if not (2 <= n_qubits <= 6):
        raise ValueError("n_qubits must be between 2 and 6 for this educational circuit")
    if len(target) != n_qubits or any(ch not in "01" for ch in target):
        raise ValueError("target must be a binary string of length n_qubits")
    try:
        from qiskit import QuantumCircuit
    except Exception as exc:
        return _unavailable("grover", exc)
    iterations = max(1, int(math.pi / 4 * math.sqrt(2**n_qubits)))
    circuit = QuantumCircuit(n_qubits, n_qubits)
    circuit.h(range(n_qubits))

    zeros = [i for i, bit in enumerate(reversed(target)) if bit == "0"]
    for _ in range(iterations):
        for i in zeros:
            circuit.x(i)
        _phase_mark_all_ones(circuit, n_qubits)
        for i in zeros:
            circuit.x(i)

        circuit.h(range(n_qubits))
        circuit.x(range(n_qubits))
        _phase_mark_all_ones(circuit, n_qubits)
        circuit.x(range(n_qubits))
        circuit.h(range(n_qubits))

    circuit.measure(range(n_qubits), range(n_qubits))
    counts = _run(circuit, shots, seed)
    success = counts.get(target, 0) / shots if shots else 0.0
    classical_baseline = 1.0 / (2**n_qubits)
    return {
        "name": "grover",
        "backend": BACKEND_AER,
        "available": True,
        "n_qubits": n_qubits,
        "target": target,
        "iterations": iterations,
        "shots": shots,
        "seed": seed,
        "counts": counts,
        "success_probability": round(success, 6),
        "classical_random_baseline": round(classical_baseline, 6),
        "expected": "marked target amplified above the uniform 1/2^n baseline",
        "passed": success >= 0.9,
    }


def run_all_experiments(shots: int = 2048, seed: int = 7) -> dict[str, Any]:
    results = [
        bell_experiment(shots=shots, seed=seed),
        bernstein_vazirani_experiment(shots=shots, seed=seed + 1),
        grover_experiment(shots=shots, seed=seed + 2),
    ]
    return {
        "engine": "rivicq-qiskit-experiments",
        "backend": BACKEND_AER if aer_ready() else BACKEND_LOCAL,
        "versions": qiskit_versions(),
        "shots": shots,
        "seed": seed,
        "note": NOTE,
        "results": results,
        "all_passed": all(bool(r.get("passed")) for r in results),
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run RivicQ local Qiskit/Aer research experiments")
    parser.add_argument("--shots", type=int, default=2048)
    parser.add_argument("--seed", type=int, default=7)
    args = parser.parse_args(argv)
    json.dump(run_all_experiments(shots=args.shots, seed=args.seed), fp=__import__("sys").stdout, indent=2)
    print()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
