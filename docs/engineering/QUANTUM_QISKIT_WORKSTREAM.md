# Quantum Computing, Qiskit, PQC Engineering & Research Workstream

- **Status:** `IMPLEMENTED`, `TESTED` (local Aer simulation); IBM Quantum hardware execution `BLOCKED` (no runtime credentials)
- **Verified on:** Python 3.13.18, `qiskit==2.6.3`, `qiskit-aer==0.18.4` (2026-12-29, macOS arm64)
- **Scope:** integrated into the existing RivicQ architecture — the production scoring path stays in Go; the Python package is the research/simulation companion; no standalone dashboard was added.

## 1. Environment and dependency pinning

| Item | Decision | Evidence |
|---|---|---|
| Python | 3.13.18 used for verification; package requires `>=3.10` | `sdk/python/pyproject.toml`, `scripts/quantum-setup.sh` |
| Qiskit | `qiskit==2.6.3` pinned | `sdk/python/requirements.txt`, `sdk/python/pyproject.toml` |
| Aer | `qiskit-aer==0.18.4` pinned | same |
| Isolation | repo-local `.venv/` (gitignored) created from `$RIVICQ_PYTHON` or the first available `python3.13/3.12/3.11/3.10` | `scripts/quantum-setup.sh` |
| Install | `bash scripts/quantum-setup.sh` (or `make quantum-env` / `make quantum-setup`) installs pinned requirements then `pip install -e sdk/python` | script prints `python`, `qiskit`, `qiskit-aer` versions |
| Graceful degradation | Without Qiskit, taxonomy functions still work; Aer tests skip and experiments return `available: false` | `sdk/python/rivicq_qiskit/test_experiments.py` (13 pass, 4 skip on Python 3.9 without Qiskit) |

Compatibility notes:

- Python 3.13 is verified end to end with Qiskit 2.6.3 and Aer 0.18.4 wheels.
- The system default `python3` on the audit host is 3.9.6, which is below the package floor; use the setup script (selects Homebrew Python 3.13 here) or pass `RIVICQ_PYTHON`.
- IBM Quantum Runtime execution is not required for any local command; it remains opt-in in the Go provider (`internal/quantum/ibmquantum`) and returns unavailable without an API key.

## 2. Simulator configuration

- Backend: `qiskit_aer.AerSimulator` (local statevector simulation, no noise model, no GPU, no IBM hardware).
- Determinism: each experiment accepts `seed` and passes it as both `AerSimulator(seed_simulator=...)` and `run(..., seed_simulator=...)`.
- Shots: default `2048`; benchmark record uses `--shots 2048 --seed 7`.
- Circuit transpilation is not required for these small circuits; Aer executes the circuits directly.

## 3. Capabilities implemented

### 3.1 Go production layer (existing, integrated — not replaced)

| Capability | Location | Evidence |
|---|---|---|
| Shor/Grover/NIST PQC taxonomy and estate scoring | `internal/quantum/qiskitprofile/profile.go` | `profile_test.go` |
| NIST PQC parameter validation (ML-KEM/ML-DSA/SLH-DSA) | `internal/quantum/nistpqc/{provider,validate}.go` | `validate_test.go` |
| Optional liboqs bridge | `internal/quantum/oqsengine/engine.go` | covered by build/tests where enabled |
| Qiskit provider adapter | `internal/quantum/qiskit/provider.go` | `provider_test.go` |
| Provider registry and IBM Quantum opt-in | `internal/quantum/provider`, `internal/quantum/ibmquantum` | Go quantum test suite |
| Quantum attestation | `internal/quantum/attestation*.go` | unit tests |
| Enterprise API surfaces | `internal/api/enterprise/handlers.go` (`/enterprise/quantum/{assessment,scan,attest/:assetId,migration-roadmap,bom/:assetId/export}`, `/scans/:id/qiskit`, `/scans/:id/intelligence`) | handler tests + `internal/api/enterprise/quantum_attestation.go` |

### 3.2 Python research companion (`sdk/python/rivicq_qiskit`)

| Module | Capability |
|---|---|
| `pipeline.py` | `classify(algorithm, key_length)`, `score_findings`, `grover_iterations`, `educational_aer_demo`, `pipeline_json` — same Shor/Grover/PQC taxonomy as Go |
| `experiments.py` | **New:** `bell_experiment`, `bernstein_vazirani_experiment`, `grover_experiment` (optimal iteration count `floor(π/4·√N)`), `run_all_experiments`, `qiskit_versions`, `aer_ready`; CLI `python -m rivicq_qiskit.experiments --shots 2048 --seed 7` |
| `agility.py` | **New:** `assess_agility(findings)` migration-wave planner and `validate_cbom(payload)` CycloneDX 1.6+ validation; CLI `python -m rivicq_qiskit.agility <report|-> [--cbom]` |
| `analyse.py` | Report ingestion + normalisation (`extract_findings`) and CLI entry point |
| `README.md` | Usage guidance; updated outputs described here |

### 3.3 Crypto-agility and migration planning

`assess_agility` groups distinct algorithms into deterministic waves:

| Wave | Meaning | Priority | Example |
|---|---|---|---|
| 0 | Discover / unclassified | P2 | unmapped custom cipher |
| 1 | Contain broken classical cryptography | P0 | MD5, SHA-1, RC4, 3DES, DES |
| 2 | Migrate Shor-vulnerable public key | P0 | RSA, ECDSA, ECDH, DH, Ed25519, X25519 |
| 3 | Strengthen symmetric/hash margin | P1 | AES-128, SHA-256 below margin |
| 4 | Maintain PQC-ready / Grover-safe | P3 | ML-KEM-768, ML-DSA, SLH-DSA, AES-256, SHA-384+ |

The plan includes per-wave dependencies/actions (hybrid ML-KEM/ML-DSA/SLH-DSA; AES-256 / SHA-384+) and an `agility_score` equal to the share of unique algorithms classified quantum-safe. It is deterministic and is a planning aid, not a certification.

### 3.4 CBOM validation

`validate_cbom` checks `bomFormat == "CycloneDX"`, `specVersion` (warns below 1.6), and `components[].cryptoProperties`; it reports algorithm counts, quantum-vulnerable count, PQC-ready count, errors and warnings. Exit code is non-zero for invalid documents when run as a CLI with `--cbom`.

## 4. Verified experiment results

Recorded in `docs/engineering/quantum-benchmark.json` (generated by `make quantum-benchmark`, command `python scripts/quantum_benchmark.py --shots 2048 --seed 7`):

| Experiment | Qubits | Shots / seed | Observed | Interpretation |
|---|---|---|---|---|
| Bell pair | 2 | 2048 / 7 | `00`: 1006, `11`: 1042; correlated fraction 1.0 | Entanglement correlation reproduced deterministically on Aer |
| Bernstein–Vazirani (secret `1011`) | 5 | 2048 / 8 | `1011`: 2048/2048 | Hidden string recovered in one oracle query |
| Grover (target `101`, 2 iterations) | 3 | 2048 / 9 | `101`: 1927/2048 = 0.9409 | Target amplified vs uniform baseline 0.125 (`floor(π/4·√8) = 2`) |

Agility demo (RSA-2048, ECDSA-P256, AES-128, AES-256, SHA-256, ML-KEM-768): score 50, 2 Shor-vulnerable, 1 Grover-marginal, 1 PQC-ready. CBOM demo (RSA + ML-KEM): valid, 1 quantum-vulnerable, 1 PQC-ready.

Reproduce:

```bash
bash scripts/quantum-setup.sh
make quantum-test
make quantum-benchmark
make quantum-experiments
PYTHONPATH=sdk/python .venv/bin/python -m rivicq_qiskit.agility path/to/scan.json
PYTHONPATH=sdk/python .venv/bin/python -m rivicq_qiskit.agility --cbom path/to/cbom.json
```

## 5. Integration with the existing architecture

- The Go engine remains the source of truth for scoring, API responses and CBOM output.
- The Python package mirrors the same taxonomy, so research experiments and migration plans agree with the product surface.
- No separate quantum dashboard was introduced; existing enterprise routes and pages consume the Go quantum layer, while the Python companion is CLI/research tooling.
- The quantum benchmark is deliberately separate from the scanner OSS benchmark (`docs/engineering/BENCHMARK_RESULTS.md`) so cryptographic simulation metrics and scanner throughput metrics are not conflated.

## 6. Limitations and blockers

- **No IBM Quantum hardware execution:** `BLOCKED` on IBM Quantum Runtime credentials and provider approval; all reported results are local Aer simulations.
- **No attack simulation on real cryptography:** circuits are small educational demonstrations (2–5 qubits). Shor factoring of real key sizes is not simulated; estimated logical qubit figures remain order-of-magnitude public estimates only.
- **No noise/error-mitigation study:** default Aer noise-free simulation only; no device calibration or transpiler optimization benchmarks yet.
- **CBOM validation scope:** validates CycloneDX envelope/cryptoProperties summary; it is not a full CycloneDX schema validator (use official schema validation for strict conformance).
- **Go/Python parity:** taxonomy parity is covered by shared test cases, but there is no automated cross-language differential test yet (`PLANNED`).

## 7. Planned follow-ups

- Cross-language parity test (Go `qiskitprofile` vs Python `classify` on a shared fixture table).
- Shor order-finding mini-circuit for N=15 with classical post-processing and explicit resource caveats.
- CBOM round-trip test using the Go exporter output.
- Optional OpenQASM 3 export for experiments and assessment of Qiskit Runtime primitives when credentials exist.
