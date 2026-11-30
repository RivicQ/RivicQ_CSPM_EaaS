# Beta Readiness

Readiness date: 2026-11-30. Branch: `feature/rivicq-platform-modernization`.

## Verdict

Ready for a controlled beta of labeled static cryptographic inventory and demo workflows. Not ready for production Enterprise, hosted EaaS, billing, or customer production data.

## Ready scope

- Static GitHub Pages demo with explicit deep-link route entries.
- Labeled demo inventory with no substituted customer assets.
- CBOM-oriented local scan flows using real scanner output only when a scanner is actually available.
- Console shell, public shell, auth flow, theme system, and marketing/demo discoverability implemented in the working tree.
- Registration password policy aligned with backend requirements.
- Tenant-scoped API handlers with regression enforcement in source.
- Additive Enterprise/core schema alignment without destructive DB changes.

## Required honesty strings

- `RivicQ GmbH i.G.`
- `RivicQ GmbH i.G. · cryptographic security platform. Control mappings are not certifications.`
- `Labeled demo inventory only. No customer assets are substituted or mixed in.`
- `PARTIALLY IMPLEMENTED — controlled pilot ready for static cryptographic inventory; production Enterprise remains BLOCKED BY EXTERNAL CONFIGURATION`.

## Entry criteria for beta

- Go build, test, vet, and gofmt pass.
- `govulncheck ./...` reports no affecting vulnerabilities.
- Web type-check, lint, and targeted Jest suites pass.
- Pages verifier passes 166 checks and live routes return 200.
- Unavailable integrations remain visibly unavailable/unconfigured.
- No billing, production secret, or production DB operation is performed.

## Exit criteria for beta

- At least five security-leader interviews are completed and outcomes are recorded. The original 2026-11-24 target date has passed; do not report it as on-time.
- Findings are triaged into product changes, documentation changes, or accepted limitations.
- Production Enterprise blockers are either resolved in an authorized deployment or explicitly carried into the next phase.

## Blockers

- Live multi-tenant behavioral tests against a real database.
- Staging verification of additive migrations on pre-existing core tables.
- Remaining high-severity security findings from the architecture/security review.
- External config: hosted DB/RLS, email, OAuth, Stripe/checkout, cloud credentials, quantum providers, HSM/QKD/QRNG hardware.
- Responsive screenshots at all requested widths.
- `gitleaks` and `npm audit` triage.

## Go / no-go statement

Go for labeled pilot inventory with real local scanner evidence and static demo navigation. No-go for production Enterprise, hosted EaaS, billing, customer production data, or any claim that external integrations are live.
