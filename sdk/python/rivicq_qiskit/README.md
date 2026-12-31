# RivicQ Qiskit pipeline (Python)

Production scoring is the Go package `internal/quantum/qiskitprofile`, wired
into `GET /api/v1/scans/:id/intelligence` and `GET /api/v1/scans/:id/qiskit`.

This directory is the **educational** Python companion:

| Path | What it does | What it does not do |
|---|---|---|
| Default (`score_findings`) | Same Shor / Grover / NIST PQC taxonomy as Go | Invoke IBM Quantum |
| Optional `qiskit` + `qiskit-aer` | Local Aer Bell-state demo | Claim a cryptographic break |
| IBM Quantum Runtime | Enterprise Go provider, opt-in API key | Required for website or CBOM scans |

```bash
bash scripts/quantum-setup.sh      # creates .venv with pinned qiskit==2.6.3, qiskit-aer==0.18.4
make quantum-test                  # Go + Python tests (.venv has Aer enabled)
make quantum-benchmark             # writes docs/engineering/quantum-benchmark.json
make quantum-analyse
make quantum-analyse QUANTUM_REPORT=reports/security/rivicq-scan.json
```

Local Aer research experiments (Bell, Bernstein–Vazirani, Grover) and the
crypto-agility planner / CycloneDX CBOM validator:

```bash
PYTHONPATH=sdk/python .venv/bin/python -m rivicq_qiskit.experiments --shots 2048 --seed 7
PYTHONPATH=sdk/python .venv/bin/python -m rivicq_qiskit.agility report.json
PYTHONPATH=sdk/python .venv/bin/python -m rivicq_qiskit.agility --cbom cbom.json
```

```python
from rivicq_qiskit import classify, score_findings

print(classify("RSA-2048", 2048).attack_class)  # shor
print(score_findings([
    {"algorithm": "RSA", "scanner": "tls"},
    {"algorithm": "ML-KEM", "scanner": "sbom"},
]).estate_score)
```

Install Aer only if you want the educational simulator:

```bash
make quantum-setup-full
```
