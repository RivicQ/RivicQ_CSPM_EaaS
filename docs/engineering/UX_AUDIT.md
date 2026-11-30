# UX Audit

Audit date: 2026-11-30. Branch: `feature/rivicq-platform-modernization`.

## Scope

- Public shell, auth flow, console shell, dashboard cards, marketing/demo discoverability, theme consistency, static Pages routes.
- Evidence reviewed: frontend audit canvas at `/Users/re1/.cursor/projects/Users-re1-re1-CSPM/canvases/rivicq-frontend-ux-audit.canvas.tsx`, source inspection, Jest, type-check, lint, and live Pages route checks.

## P0 findings

### Password policy contradiction

Baseline `web/src/pages/AuthPage.tsx` accepted eight-character passwords and displayed `Use at least 8 characters`, while `internal/authn/password.go` requires 12–72 bytes and three of four character classes. Users could complete the form only to receive a server-side rejection.

Remediation:

- Added `web/src/utils/passwordPolicy.ts` mirroring the backend policy and error ordering.
- Registration submit state now follows the shared policy.
- Login submit state only requires a non-empty password so existing credentials are not blocked by a newer policy.
- Helper text shows the specific policy error while typing.
- Tests cover short, common, weak-class, whitespace, byte-ceiling, email-derived, organization-derived, and compliant passwords.

### Strength meter overflow

Baseline `passwordStrength` could return score 4 while the label map had four entries and progress divided by 3, producing a 133% bar and a fallback `Weak` label.

Remediation clamps the score to the label map range and keeps progress within 0–100%.

## Verified UX work in this branch

- Console shell parity tests cover navigation, compact/expanded states, and dashboard card behavior.
- Public shell, auth chrome, TrademarkNotice, and CompanyFooter are wired into the tracked component set.
- Marketing and Archify map cards link into the interactive demo, workflow studio, showcase, and docs.
- Static Pages route entries cover `/demo/`, `/workflows/`, `/dashboard/`, `/pricing/`, `/register/`, `/login/`, and `/contact/` with explicit `history.replaceState` bootstrap.
- Live Pages checks returned 200 for all required routes and docs.
- Truthful status strings remain in place: `PARTIALLY IMPLEMENTED — controlled pilot ready for static cryptographic inventory; production Enterprise remains BLOCKED BY EXTERNAL CONFIGURATION`.

## Product honesty constraints

- Do not describe control mappings as certifications.
- Do not imply live backend behavior from the static demo.
- Do not claim customer assets are present in demo inventory.
- Do not claim email confirmation, billing activation, OAuth, quantum verification, or cloud inventory when those integrations are unconfigured.

## Remaining UX gaps

- Browser screenshots at 1920x1080, 1600x900, 1440x900, 1366x768, tablet, and mobile widths remain unavailable locally. This audit cannot claim visual acceptance at those widths.
- The password policy is mirrored manually in TypeScript; a future generated policy artifact could eliminate drift risk.
- The public shell still needs live copy review with security-leader interview feedback.
- The founder validation target of five security-leader interviews by 2026-11-24 has passed; record the outcome or reschedule it rather than presenting it as open and on-time.
