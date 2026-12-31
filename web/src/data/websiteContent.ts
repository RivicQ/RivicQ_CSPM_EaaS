import type { ArchifyDiagramId } from './archifyDiagrams';

export type CapabilityStatus = 'ready' | 'limited' | 'experimental' | 'planned' | 'blocked';

export type StatusMeta = {
  label: string;
  detail: string;
  chipColor: 'success' | 'info' | 'warning' | 'default' | 'error';
};

export const STATUS_META: Record<CapabilityStatus, StatusMeta> = {
  ready: {
    label: 'Completed and tested',
    detail: 'Verified in the current codebase with automated tests or documented local validation.',
    chipColor: 'success',
  },
  limited: {
    label: 'Partially implemented',
    detail: 'Available only within the stated boundary; operator setup or external credentials may be required.',
    chipColor: 'info',
  },
  experimental: {
    label: 'Implemented but not fully tested',
    detail: 'Exploratory surface with no production compatibility promise.',
    chipColor: 'warning',
  },
  planned: {
    label: 'Planned',
    detail: 'Designed or scaffolded only; do not rely on it in a production workflow.',
    chipColor: 'default',
  },
  blocked: {
    label: 'Blocked',
    detail: 'Cannot run until customer credentials, operator configuration or an external approval exists.',
    chipColor: 'error',
  },
};

export const PUBLIC_STATUS_LINE =
  'PARTIALLY IMPLEMENTED — controlled pilot ready for static cryptographic inventory; production Enterprise remains BLOCKED BY EXTERNAL CONFIGURATION.';

export const PROBLEM_CARDS = [
  {
    title: 'Cryptography hides across the estate',
    body:
      'Algorithms, keys, certificates and protocol choices live in repositories, containers, TLS endpoints, firmware, SBOMs and purchased software. Manual inventories go stale before they finish.',
  },
  {
    title: 'Quantum exposure is difficult to sequence',
    body:
      'RSA, ECDSA, ECDH and legacy hashes still protect long-lived data. Teams need a classified cryptographic inventory before they can decide what to migrate first.',
  },
  {
    title: 'Policy drift reaches production',
    body:
      'Without deterministic gates, weak cryptography ships quietly and exceptions end up in spreadsheets instead of reproducible, tenant-scoped evidence.',
  },
  {
    title: 'Cloud, supply chain and OT views diverge',
    body:
      'Cloud accounts, Kubernetes workloads, partner devices and software bills of materials each expose a different slice of the same cryptographic surface.',
  },
  {
    title: 'Evidence does not survive review',
    body:
      'A dashboard screenshot is not audit evidence. Security teams need machine-readable CBOMs, explicit scope and replayable scans they can attach to a decision.',
  },
  {
    title: 'Findings are not a migration plan',
    body:
      'A list of weak algorithms does not tell an owner what to change, in what order, or how to prove the fix. Migration classes and verification rescans close that gap.',
  },
] as const;

export const WHAT_RIVICQ_DOES = [
  {
    step: '01',
    title: 'Discover authorized targets',
    body:
      'Run the open-source CLI, CI action or deployed API against source trees, websites, TLS/SSH services, SBOMs, host metadata and declared workloads.',
  },
  {
    step: '02',
    title: 'Identify cryptography',
    body:
      'Normalize observations into crypto assets: algorithms, key sizes, certificates, protocols, libraries and the locations that use them.',
  },
  {
    step: '03',
    title: 'Assess risk and policy',
    body:
      'Apply deterministic policy rules, severity and local quantum-readiness classification. A classification is not a claim that an algorithm is broken today.',
  },
  {
    step: '04',
    title: 'Return evidence and a plan',
    body:
      'Export CycloneDX CBOM evidence, gate decisions, migration classes and a prioritized roadmap that a security or engineering owner can act on.',
  },
] as const;

export type WalkthroughStage = {
  id: string;
  label: string;
  title: string;
  summary: string;
  inputs: string[];
  processing: string[];
  components: string[];
  output: string;
  next: string;
  boundary: string;
  status: CapabilityStatus;
};

export const WALKTHROUGH_STAGES: readonly WalkthroughStage[] = [
  {
    id: 'discover',
    label: 'Discover',
    title: 'Discover authorized cryptographic surfaces',
    summary:
      'An operator or CI job selects an authorized target — a repository, public website, TLS endpoint, SBOM, host or declared workload — and starts a scoped scan.',
    inputs: [
      'Authorized source tree, URL, TLS/SSH endpoint, SBOM or host/declared-pod target',
      'Scan profile and tenant or project scope',
    ],
    processing: [
      'Resolve the target and select built-in scanners for that target type',
      'Collect static metadata and protocol handshakes within the configured scope',
    ],
    components: ['rivicq CLI', 'Deployed Go API', 'TLS / SSH / HTTP / SBOM / repository scanners'],
    output: 'Raw observations with target, location and scanner provenance.',
    next: 'Identify',
    boundary:
      'Static analysis only for source, firmware and identity files. No live customer cloud or production estate is scanned from GitHub Pages.',
    status: 'ready',
  },
  {
    id: 'identify',
    label: 'Identify',
    title: 'Turn observations into a cryptographic inventory',
    summary:
      'The intelligence layer normalizes raw observations and classifies what cryptography is present, where it lives and what it protects.',
    inputs: ['Raw scanner observations', 'Optional SBOM components and certificate metadata'],
    processing: [
      'Parse algorithms, key sizes, protocol versions, cipher suites, certificates and components',
      'Normalize duplicate findings into crypto assets and dependency records',
    ],
    components: ['Normalization', 'Algorithm and certificate classifiers', 'SBOM and CBOM model'],
    output: 'A normalized inventory of algorithms, certificates, protocols, keys and affected components.',
    next: 'Assess',
    boundary:
      'RSA-2048 is reported as classified, not automatically marked vulnerable. Static inventory cannot prove runtime key usage or protected-key material.',
    status: 'ready',
  },
  {
    id: 'assess',
    label: 'Assess',
    title: 'Score posture, apply policy and classify quantum risk',
    summary:
      'Deterministic rules turn the inventory into findings, a policy decision and a local quantum-readiness view.',
    inputs: ['Normalized crypto inventory', 'Policy profile and fail-on threshold', 'Local Qiskit taxonomy inputs'],
    processing: [
      'Evaluate policy rules into BLOCK, WARN, PASS or INFORM decisions',
      'Compute severity, audit-style posture and migration classes; expose a local Qiskit readiness score',
    ],
    components: ['Risk engine', 'Policy gate', 'Local Qiskit scoring taxonomy'],
    output: 'Findings, gate decision, posture score and quantum-risk classification for each finding.',
    next: 'Prepare',
    boundary:
      'Mappings and scores are engineering planning signals. Qiskit scoring is a local taxonomy, not an IBM Quantum hardware result or a certification.',
    status: 'ready',
  },
  {
    id: 'prepare',
    label: 'Prepare',
    title: 'Produce CBOM evidence and a migration plan',
    summary:
      'Operators attach machine-readable evidence to a decision and group findings into actionable migration work.',
    inputs: ['Findings and gate decision', 'CBOM export request or CI policy output'],
    processing: [
      'Generate CycloneDX CBOM evidence from the scan',
      'Group findings by migration class, owner and priority; record verification steps',
    ],
    components: ['CycloneDX CBOM exporter', 'Migration planner', 'CLI JSON output and repository evidence'],
    output: 'A CycloneDX CBOM, prioritized remediation queue and rescan-verification plan.',
    next: 'Monitor',
    boundary:
      'The roadmap is planning guidance. Applying changes to applications, HSMs or networks remains the customer team’s responsibility.',
    status: 'ready',
  },
  {
    id: 'monitor',
    label: 'Monitor',
    title: 'Compare baselines and watch for drift',
    summary:
      'The same evidence model can be compared over time so new algorithms, certificates or dependencies surface against an approved baseline.',
    inputs: ['Approved CBOM baseline', 'Rescan scope, optional enterprise connectors'],
    processing: [
      'Run on-demand or scheduled rescans and compare new evidence with the baseline',
      'Pull read-only metadata from configured connectors such as Vanta and IBM Key Protect',
    ],
    components: ['Scan comparison', 'Tenant-scoped inventory store', 'Enterprise connector hub (read-only)'],
    output: 'Drift changes, newly introduced findings and updated evidence for review.',
    next: 'Manage',
    boundary:
      'Continuous scheduling, real-time events and runtime Kubernetes/host sensors are planned. Connector syncs are tested against mock services; live runs require customer credentials and consent.',
    status: 'limited',
  },
  {
    id: 'manage',
    label: 'Manage',
    title: 'Govern remediation, access and audit evidence',
    summary:
      'Enterprise operators scope work by tenant, enforce server-side roles, retain evidence for review and forward signed notifications.',
    inputs: ['Tenant identity and licence claims', 'Findings, exceptions and evidence records'],
    processing: [
      'Enforce tenant isolation and RBAC on covered API routes',
      'Record audit events; expose policy and control-mapping views; sign outbound webhook tests',
    ],
    components: ['Enterprise control plane', 'RBAC and audit viewer', 'Signed webhook manager', 'SIEM integrations'],
    output: 'Scoped remediation records and reviewable evidence with export/notification paths.',
    next: 'Rescan to verify the fix',
    boundary:
      'SSO IdP handshake and automatic SIEM forwarding are incomplete. QRadar ingest is read-only; Splunk, Microsoft Sentinel and Elastic remain planned.',
    status: 'limited',
  },
];

export type ModuleEntry = {
  name: string;
  status: CapabilityStatus;
  description: string;
  boundary: string;
};

export type ModuleGroup = {
  title: string;
  blurb: string;
  modules: ModuleEntry[];
};

export const MODULE_GROUPS: readonly ModuleGroup[] = [
  {
    title: 'Discover & inventory',
    blurb: 'Establish an authorized view of where cryptography and crypto-relevant components exist.',
    modules: [
      {
        name: 'Cryptographic discovery',
        status: 'ready',
        description:
          'Built-in scanners cover source repositories, TLS/SSH/HTTP endpoints, SBOMs, host metadata and declared pods through the CLI or API.',
        boundary: 'Static metadata, public endpoints or operator-authorized targets only.',
      },
      {
        name: 'Firmware & identity inspection',
        status: 'limited',
        description:
          'Static analysis and comparison for firmware fixtures and certificate/identity inputs, bounded to metadata.',
        boundary: 'No firmware execution, silicon attestation, flashing or protected-key extraction.',
      },
      {
        name: 'Cloud & Kubernetes inventory',
        status: 'blocked',
        description:
          'Enterprise console and API paths model cloud accounts and CNCF tooling with tenant-scoped records.',
        boundary: 'Live syncs require customer credentials, deployed connectors and operator configuration.',
      },
    ],
  },
  {
    title: 'Analyze & decide',
    blurb: 'Convert inventory into evidence and deterministic decisions that CI and security teams can act on.',
    modules: [
      {
        name: 'CycloneDX CBOM evidence',
        status: 'ready',
        description:
          'Exports machine-readable cryptographic bills of materials from scans so evidence can travel with code and reviews.',
        boundary: 'Schema coverage follows the implemented exporter; not a certification.',
      },
      {
        name: 'Risk classification & policy gate',
        status: 'ready',
        description:
          'Classifies findings and returns BLOCK / WARN / PASS decisions with fail-on exit codes and a GitHub Action.',
        boundary: 'RSA-2048 is classified, not automatically vulnerable; rules reflect configured policy.',
      },
      {
        name: 'PQC readiness & migration planning',
        status: 'limited',
        description:
          'Local scoring taxonomy, migration classes and crypto-agility planning for sequencing post-quantum work.',
        boundary: 'Not an IBM Quantum job or hardware attestation; no automated code rewriting.',
      },
    ],
  },
  {
    title: 'Govern & operate',
    blurb: 'Run scoped, reviewable security operations when the Enterprise control plane is deployed and configured.',
    modules: [
      {
        name: 'Tenant isolation, RBAC & audit',
        status: 'limited',
        description:
          'JWT-derived tenant scope, server-side roles on covered routes, workspace invites and a configured audit log viewer.',
        boundary: 'Requires deployed Enterprise API and licence. SSO IdP handshake remains an operator integration task; email delivery is manual.',
      },
      {
        name: 'Enterprise connector hub',
        status: 'limited',
        description:
          'Read-only Vanta, IBM Key Protect and IBM QRadar connectors with encrypted credentials and per-resource sync outcomes.',
        boundary: 'Tested against local Postgres and mock provider APIs; live runs need customer credentials and admin consent.',
      },
      {
        name: 'Continuous monitoring & drift',
        status: 'planned',
        description:
          'Scheduled rescans, comparison baselines and drift review fit the evidence model; real-time events and runtime sensors are roadmap work.',
        boundary: 'Do not treat simulated workflow animations or seeded demo data as live detection.',
      },
      {
        name: 'Compliance evidence views',
        status: 'limited',
        description:
          'Engineering control mappings for frameworks such as DORA, NIS2, CRA, NIST, ISO 27001 and eIDAS 2.0.',
        boundary: 'Mappings are not certifications, audits or legal advice.',
      },
    ],
  },
  {
    title: 'Extend & integrate',
    blurb: 'Use the CLI, API and standalone sandbox where they are genuinely implemented — with clear boundaries.',
    modules: [
      {
        name: 'REST API & signed webhooks',
        status: 'limited',
        description:
          'OpenAPI-described Go API for scans, evidence and enterprise resources, plus signed webhook registration and test delivery.',
        boundary: 'Automatic dispatch into every scan/security event is not yet wired into the scan pipeline.',
      },
      {
        name: 'EaaS standalone sandbox',
        status: 'limited',
        description:
          'Separate :9091 service exposing classical crypto operations and experimental ML-KEM-768 / ML-DSA-65 via its own API and beta intake.',
        boundary: 'File-backed sandbox state, no hosted production database, no Stripe collection, no email delivery; not part of CSPM scores.',
      },
      {
        name: 'Qiskit / Aer research companion',
        status: 'limited',
        description:
          'Pinned Qiskit/Aer experiments and a deterministic crypto-agility/CBOM validator in the Python SDK.',
        boundary: 'Local simulation only; not IBM Quantum hardware and not an attack on real cryptography.',
      },
    ],
  },
];

export type ArchLayer = {
  id: string;
  label: string;
  title: string;
  status: CapabilityStatus;
  bullets: string[];
};

export const CLOUD_ARCH_LAYERS: readonly ArchLayer[] = [
  {
    id: 'pages',
    label: 'Static surface',
    title: 'GitHub Pages website, documentation and labeled demos',
    status: 'ready',
    bullets: [
      'React public site, docs hub, Archify diagrams, pilot gate and labeled Graph demo',
      'Runs no scanner, holds no customer data and never receives backend secrets',
      'Clearly marks sample data; links to the separately deployed API for live use',
    ],
  },
  {
    id: 'api',
    label: 'Control plane',
    title: 'Separately deployed Go API + PostgreSQL',
    status: 'limited',
    bullets: [
      'Gin API with authentication, tenant derivation, edition/licence enforcement and scan records',
      'PostgreSQL for tenant-scoped state; environment-provided JWT and bootstrap secrets',
      'Must be deployed and configured by the operator; not hosted on GitHub Pages',
    ],
  },
  {
    id: 'engine',
    label: 'Scan engine',
    title: 'Shared CLI / API cryptographic discovery and intelligence',
    status: 'ready',
    bullets: [
      'TLS, SSH, HTTP, SBOM, repository, host and declared-pod discovery',
      'Normalization, risk, deterministic policy gate, local Qiskit taxonomy and CycloneDX CBOM export',
      'Same engine in Community and Enterprise; licences gate the control-plane layers',
    ],
  },
  {
    id: 'enterprise',
    label: 'Enterprise layers',
    title: 'Licensed connectors, inventory views and governance',
    status: 'limited',
    bullets: [
      'Multi-cloud account inventory, CNCF tooling, Terraform/IaC views and conformance mappings',
      'Read-only Vanta / IBM Key Protect / IBM QRadar connectors with envelope-encrypted credentials',
      'Live provider access needs customer credentials and consent; SSO handshake remains partial',
    ],
  },
  {
    id: 'eaas',
    label: 'Separate sandbox',
    title: 'EaaS binary on :9091 — not the CSPM scanner',
    status: 'limited',
    bullets: [
      'Classical AES-256-GCM, HMAC-SHA-256, SHA-256 and random operations; experimental ML-KEM-768 / ML-DSA-65',
      'Atomic JSON store, API keys, numeric quotas and self-service beta registrations',
      'No hosted production database, payment collection, email or CAVP/FIPS validation',
    ],
  },
];

export const ENTERPRISE_BOUNDARIES = [
  {
    title: 'Identity & access',
    body: 'Licence verification, JWT-derived tenant scope and server-side RBAC are enforced on covered Enterprise routes. OIDC exists in parts; a complete SAML/OIDC IdP handshake remains an operator integration task, and email invites are relayed manually.',
  },
  {
    title: 'Connectors & credentials',
    body: 'Connector credentials are sealed at rest with AES-256-GCM bound to the tenant and connector IDs. Vanta Build API, IBM Key Protect and QRadar are read-only and tested against mock services; live runs require customer credentials and admin consent.',
  },
  {
    title: 'Cloud & Kubernetes scope',
    body: 'Cloud account inventory and CNCF tooling are tenant-scoped control-plane records. Live collection depends on deployed connectors and customer credentials; no production cloud is scanned by this static site.',
  },
  {
    title: 'Evidence, compliance & SIEM',
    body: 'Compliance views map implementation evidence to frameworks and are not certifications. QRadar read-only offense ingest is implemented; signed webhook delivery is a test path, not automatic forwarding; Splunk, Sentinel and Elastic are planned.',
  },
] as const;

export const ENTERPRISE_JOURNEY = [
  {
    step: '01',
    title: 'Scope the estate and authorize targets',
    body: 'Name the repositories, endpoints, cloud accounts and stakeholders in scope. Agree what evidence the security team needs and which targets are allowed.',
  },
  {
    step: '02',
    title: 'Deploy the API and configure identity',
    body: 'Run the separately deployed Go API and PostgreSQL with operator-owned secrets, a valid Enterprise licence and RBAC. Plan any SSO IdP handshake as an explicit integration task.',
  },
  {
    step: '03',
    title: 'Connect sources with least privilege',
    body: 'Start with CLI/CI repository scans, then add read-only connectors or cloud inventory where credentials and consent exist. Credentials are never returned by the API.',
  },
  {
    step: '04',
    title: 'Validate findings and evidence',
    body: 'Review CBOM evidence, policy gates, tenant scoping and role boundaries against real scans. Treat compliance mappings as engineering evidence, not an audit opinion.',
  },
  {
    step: '05',
    title: 'Operate, rescan and review',
    body: 'Use rescans to verify fixes. Forward evidence through approved channels; do not assume automatic SIEM delivery or continuous runtime detection where those remain planned.',
  },
] as const;

export const OPEN_SOURCE_FEATURES = [
  'Apache-2.0 Community engine and `rivicq` CLI',
  'Repository, TLS/SSH/HTTP, SBOM, host and declared-pod discovery',
  'Deterministic policy gate with fail-on exit codes and composite GitHub Action',
  'CycloneDX CBOM evidence and static firmware/identity analysis',
] as const;

export const OPEN_SOURCE_LIMITS = [
  'Enterprise control plane is commercial and licensed separately; cloning the repo does not grant it.',
  'Static analysis only: no live silicon attestation, protected-key extraction or firmware execution.',
  'SSO, automatic SIEM forwarding, runtime sensors and hosted multi-cloud sync are not Community features.',
] as const;

export type SiemStatus = {
  target: string;
  status: CapabilityStatus;
  direction: string;
  detail: string;
};

export const SIEM_STATUS: readonly SiemStatus[] = [
  {
    target: 'IBM QRadar',
    status: 'limited',
    direction: 'Read-only ingest',
    detail:
      'Offense metadata ingestion connector implemented and tested against mock APIs. Live use requires customer credentials and consent. Read-only: RivicQ does not write back to QRadar.',
  },
  {
    target: 'Signed outbound webhooks',
    status: 'limited',
    direction: 'RivicQ → endpoint',
    detail:
      'Registration, secret-backed HMAC-SHA256 signatures and a test-delivery path are implemented. Automatic dispatch from every scan/security event is not wired yet.',
  },
  {
    target: 'Splunk',
    status: 'planned',
    direction: 'Forwarding',
    detail: 'No verified Splunk integration. Configuration requests return an honest not-implemented response rather than a success message.',
  },
  {
    target: 'Microsoft Sentinel',
    status: 'planned',
    direction: 'Forwarding',
    detail: 'No verified Sentinel connector or Logs Ingestion API integration in this codebase.',
  },
  {
    target: 'Elastic Security',
    status: 'planned',
    direction: 'Forwarding',
    detail: 'No verified Elastic forwarding integration in this codebase.',
  },
];

export const SELECTED_HOME_DIAGRAMS: readonly ArchifyDiagramId[] = [
  'architecture',
  'operator',
  'dataflow',
  'pqc',
];

export const SHOWCASE_CARDS = [
  {
    title: 'What you see',
    body:
      'A posture overview: asset totals, severity mix, algorithm distribution, affected locations and a quantum-readiness view. Every number on this page is labelled sample data unless it came from a scan you ran against the deployed API.',
  },
  {
    title: 'What you can do',
    body:
      'Start the interactive demo scan from this page with a repository or website target, open the console walkthrough, or export a CycloneDX CBOM and policy gate result from a real CLI or API scan.',
  },
  {
    title: 'How cryptographic risk is represented',
    body:
      'Findings carry severity, algorithm and location, a deterministic policy decision (BLOCK / WARN / PASS / INFORM) and a local quantum-readiness class. RSA-2048 is classified, not automatically declared vulnerable.',
  },
  {
    title: 'How findings become tasks',
    body:
      'Each finding maps to a migration class, an owner and a verification rescan. CBOM evidence and the gate result travel with the code review, so a fix is proven by fresh evidence rather than a screenshot.',
  },
] as const;

export const BETA_OFFERS = [
  'Community CBOM scanning of repositories, websites, hosts, SBOMs and declared Kubernetes workloads',
  'The labelled console walkthrough, findings and report views',
  'Local Qiskit-style readiness taxonomy — a planning signal, not IBM Quantum hardware',
  'Separate EaaS early sandbox on manual review (classical operations; ML-KEM-768 / ML-DSA-65 experimental)',
] as const;

export const BETA_STEPS = [
  {
    step: '01',
    title: 'Apply',
    body: 'Submit the beta form with your work email, organisation, intended edition and use case. No payment details are requested.',
  },
  {
    step: '02',
    title: 'Manual review',
    body: 'RivicQ reviews each request by hand. A submission is recorded as received_pending_review — it is not an invitation, approval or contract.',
  },
  {
    step: '03',
    title: 'Onboarding',
    body: 'Approved teams receive onboarding instructions from sales@rivicq.com, including whether access is hosted, self-hosted or a labelled demo workspace.',
  },
  {
    step: '04',
    title: 'Evaluate',
    body: 'Run authorized scans, review CBOM evidence and share feedback. Access can end at any time while the programme is in beta.',
  },
] as const;

export const CONSOLE_ACCESS = [
  {
    title: 'Sign in',
    body:
      'The console starts at /login. Sessions are server-issued JWTs; on this static Pages build there is no password backend, so sign-in needs a deployed API.',
    action: { label: 'Open sign in', to: '/login' },
  },
  {
    title: 'Create an account',
    body:
      'Registration at /register creates a Community workspace on a deployed API. It does not grant Enterprise entitlements, which require a licence.',
    action: { label: 'Go to registration', to: '/register' },
  },
  {
    title: 'Interactive demo',
    body:
      'The demo runs in your browser with clearly labelled sample data and needs no account. It is a walkthrough of the product path, not customer telemetry.',
    action: { label: 'Open the demo', to: '/demo' },
  },
] as const;

export const OPEN_SOURCE_STEPS = [
  {
    title: 'Clone the repository',
    command: 'git clone https://github.com/RivicQ/RivicQ_CSPM_EaaS.git',
    note: 'Apache-2.0 Community source. No cloud credentials are needed to build the CLI.',
  },
  {
    title: 'Build the scanner CLI',
    command: 'make build-rivicq',
    note: 'Produces ./bin/rivicq from cmd/rivicq using the repository Go module.',
  },
  {
    title: 'Scan and enforce a gate',
    command: './bin/rivicq scan . --format json --fail-on BLOCK',
    note: 'Static discovery over an authorized tree with exit codes suitable for CI.',
  },
  {
    title: 'Run the Community API',
    command: 'make dev-backend',
    note: 'Starts the Go API on :8080 with PostgreSQL; pair with make dev-frontend on :3000.',
  },
] as const;

export const OS_TO_ENTERPRISE = [
  {
    stage: 'Open Source',
    body:
      'Apache-2.0 engine, CLI, scanners, policy gate and CycloneDX CBOM export. Clone it and scan authorized targets without a licence.',
  },
  {
    stage: 'Evaluation',
    body:
      'Run the API locally with PostgreSQL and test tenant scope, RBAC and the evidence path against your own authorized targets.',
  },
  {
    stage: 'Beta',
    body:
      'Apply to evaluate the console, reports and roadmap capabilities with RivicQ guidance. Submissions are reviewed manually.',
  },
  {
    stage: 'Enterprise Adoption',
    body:
      'A commercial licence unlocks the Enterprise control plane, configured connectors, governance views, audit evidence and contracted support.',
  },
] as const;
