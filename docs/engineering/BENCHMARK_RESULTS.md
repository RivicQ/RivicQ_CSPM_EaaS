# Open-Source Scanner Benchmark Results

Generated: 2026-12-29T13:53:13Z

Method: `bin/rivicq scan <corpus> --format json --fail-on NONE --include-fixtures`,
3 timed runs per corpus, external PATH tools (disabled via RIVICQ_EXTERNAL_TOOLS=0).
Every corpus is downloaded from `codeload.github.com` at a pinned commit and verified by SHA-256
before scanning. The engine is deterministic on the same tree; timings vary by host load.

| Corpus | Ref | Commit | License | Files | Size (MB) | SHA-256 (prefix) |
|---|---|---|---|---:|---:|---|
| google-tink | `v1.7.0` | `9940095f3081` | Apache-2.0 | 3402 | 67.3 | `b39c6c4d62a93639…` |
| cloudflare-circl | `v1.6.5` | `cfa7c70defd8` | BSD-3-Clause | 763 | 52.2 | `7c6b9d0de4a3b0ff…` |
| pq-crystals-kyber | `v3.0` | `8e9308bd0f25` | CC0-1.0 | 124 | 0.5 | `7ea37d307d28d472…` |
| cyclonedx-bom-examples | `7d9172d00c88c05a8f1ccb90589d111870fc9d86` | `7d9172d00c88` | Apache-2.0 | 128 | 38.2 | `942c50707c46212c…` |

| Corpus | Median (s) | Runs (s) | Findings | Crypto assets | Crit/High/Med/Low | Gate |
|---|---:|---|---:|---:|---|---|
| google-tink | 23.83 | 23.85, 23.83, 17.55 | 21 | 21 | 8/2/10/1 | BLOCK |
| cloudflare-circl | 13.33 | 18.29, 13.33, 3.46 | 122 | 122 | 0/0/38/84 | ALLOW |
| pq-crystals-kyber | 0.04 | 0.04, 0.04, 0.04 | 9 | 9 | 0/0/0/9 | ALLOW |
| cyclonedx-bom-examples | 4.31 | 4.31, 5.09, 4.26 | 1 | 1 | 0/0/0/1 | ALLOW |

Totals across 4 corpora: 153 findings, 41.51s median sum, go version go1.26.11 darwin/arm64, Python 3.9.6.

## Reading these results

- These are **throughput and inventory** measurements on real open-source trees, not accuracy claims.
  Findings are unlabelled scanner output; no ground-truth precision/recall is implied.
- Some findings are expected in crypto libraries (legacy algorithms in test vectors, sample keys in tests)
  and are reported as-is by the scanner; the gate decision is recorded verbatim.
- `cc0`/`BSD`/`Apache-2.0` licences belong to the upstream corpora; archives are not committed to this repository.

## Reproduce

```bash
make build-rivicq
python3 scripts/run_oss_benchmark.py
```
