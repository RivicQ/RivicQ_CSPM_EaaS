# Scanner Validation

Audit date: 2026-11-30. Branch: `feature/rivicq-platform-modernization`.

## Principle

RivicQ must not present a scanner result as verified unless a real scanner, provider, or evidence source produced it. Unconfigured integrations return an explicit unavailable state with `source: "unconfigured"`.

## Scanner surfaces reviewed

| Surface | Evidence | Validation status |
| --- | --- | --- |
| CBOM scan | `internal/api/enterprise/handlers.go:114` routes to `shared.ScanCBOMReport` | Go tests pass; live scan requires configured scan manager/data |
| Cloud config | `internal/api/enterprise/handlers.go:154-156` AWS/GCP/Azure configuration routes | Routes exist; live cloud APIs require credentials and were not configured |
| Cloud SDK clients | `internal/gcpcloud/client.go:27`, `internal/quantum/ibm_quantum.go:79` | Clients exist; no live provider calls were validated |
| Terraform | `internal/api/enterprise/terraform.go` | Handler routes and tenant-scoped read fixed; no verified Terraform backend configured |
| CNCF tools | `internal/api/enterprise/cncf.go` | Handler routes and tenant-scoped writes fixed; no live tool metrics claimed |
| Kubernetes | `internal/api/enterprise/handlers.go:183-187` | Scan routes exist; no live cluster validated |
| Optional local scanners | `docs/INTEGRATIONS.md` | Syft, Trivy, Grype, Gitleaks, OSV are optional PATH integrations; availability not asserted in this run |

## Fixtures

- `fixtures/crypto-test`, `fixtures/crypto-test-ec`, and `fixtures/vulnerable-go` provide deterministic local crypto evidence fixtures.
- Partner fixtures under `fixtures/partners` support deterministic artifact analysis.
- `internal/intelligence` tests pass and cover evidence-related logic without external providers.

## Commands executed

```bash
go build ./...
go test ./...
go vet ./...
test -z "$(gofmt -l .)"
govulncheck ./...
```

Result: all passed; `govulncheck` reported no affecting vulnerabilities after the OTel upgrade.

## What is not validated

- No real AWS, GCP, Azure, IBM Cloud, Kubernetes cluster, Terraform state, or IBM Quantum/HPCS provider was contacted.
- No HSM, QKD, QRNG, or wireless hardware evidence was collected.
- No production scanner queue was exercised.
- No customer asset was substituted into the demo inventory.
- No billing/checkout flow was activated.

## Acceptance rule

A scanner capability may be described as live only when its adapter returns data from a configured real source and tests cover that adapter. Otherwise the UI and docs must use unavailable/unconfigured language.
