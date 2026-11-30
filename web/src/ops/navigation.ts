export type OpsSection = 'Overview' | 'Discovery' | 'Intelligence' | 'Reporting' | 'Platform' | 'Enterprise';

export type OpsRoute = {
  text: string;
  path: string;
  section: OpsSection;
  keywords: string[];
  enterpriseOnly?: boolean;
  adminOnly?: boolean;
  demoOnly?: boolean;
};

export const OPS_ROUTES: OpsRoute[] = [
  { text: 'Overview', path: '/dashboard', section: 'Overview', keywords: ['command', 'ciso', 'home'] },
  { text: 'Account Centre', path: '/account', section: 'Overview', keywords: ['profile', 'security', 'mfa', 'preferences', 'privacy'] },
  { text: 'Onboarding', path: '/onboarding', section: 'Overview', keywords: ['client', 'checklist', 'getting started', 'welcome'] },

  { text: 'Findings', path: '/findings', section: 'Discovery', keywords: ['critical', 'high', 'evidence', 'remediation', 'queue'] },
  { text: 'Assets', path: '/assets', section: 'Discovery', keywords: ['inventory', 'crypto', 'certificate', 'key'] },
  { text: 'Scans', path: '/scanner', section: 'Discovery', keywords: ['cbom', 'github', 'website', 'history', 'failed'] },
  { text: 'CBOM', path: '/bom', section: 'Discovery', keywords: ['sbom', 'cspm', 'inventory', 'explorer'] },

  { text: 'Crypto Posture', path: '/cspm', section: 'Intelligence', keywords: ['cspm', 'risk', 'score'] },
  { text: 'PQC planning', path: '/migration', section: 'Intelligence', keywords: ['quantum', 'readiness', 'roadmap', 'hybrid', 'migration'] },
  { text: 'Governance', path: '/governance', section: 'Intelligence', keywords: ['compliance', 'controls', 'dora', 'nis2', 'mapping'] },
  { text: 'API Security', path: '/security/api', section: 'Intelligence', keywords: ['tls', 'https'] },
  { text: 'AIBOM', path: '/security/ai', section: 'Intelligence', keywords: ['ai', 'model', 'aibom'], enterpriseOnly: true },

  { text: 'Reports', path: '/analytics', section: 'Reporting', keywords: ['trend', 'export', 'executive'] },

  { text: 'PATH Scanners', path: '/tools', section: 'Platform', keywords: ['trivy', 'syft', 'gitleaks', 'osv', 'devsecops'] },
  { text: 'Ecosystem', path: '/ecosystem', section: 'Platform', keywords: ['sdk', 'cli', 'plugin'] },
  { text: 'Pipeline', path: '/pipeline', section: 'Platform', keywords: ['ci', 'github actions', 'gate'] },
  { text: 'Workflow Studio', path: '/workflow-studio', section: 'Platform', keywords: ['animation', 'devsecops', 'archify', 'stage', 'flow'] },
  { text: 'CRM', path: '/crm', section: 'Platform', keywords: ['leads', 'sales', 'funnel'], adminOnly: true },
  { text: 'Production readiness', path: '/readiness', section: 'Platform', keywords: ['cloud', 'quantum', 'hardware', 'eaas', 'security'], adminOnly: true },

  { text: 'HSM & Quantum', path: '/connectors/hsm', section: 'Enterprise', keywords: ['pkcs11', 'ibm', 'hbom'], enterpriseOnly: true },
  { text: 'Cloud Posture', path: '/enterprise/cloud-posture', section: 'Enterprise', keywords: ['aws', 'gcp', 'azure'], enterpriseOnly: true },
  { text: 'Compliance', path: '/enterprise/compliance', section: 'Enterprise', keywords: ['framework', 'gap'], enterpriseOnly: true },
  { text: 'Quantum', path: '/enterprise/quantum', section: 'Enterprise', keywords: ['qiskit', 'attestation'], enterpriseOnly: true },
  { text: 'Multi-Cloud', path: '/enterprise/multicloud', section: 'Enterprise', keywords: ['connector', 'account'], enterpriseOnly: true },
  { text: 'Inventory', path: '/enterprise/inventory', section: 'Enterprise', keywords: ['crud'], enterpriseOnly: true },
  { text: 'CSPM', path: '/enterprise/cspm', section: 'Enterprise', keywords: ['posture'], enterpriseOnly: true },
  { text: 'Conformance Packs', path: '/enterprise/conformance-packs', section: 'Enterprise', keywords: ['cis', 'nist'], enterpriseOnly: true },
  { text: 'Terraform', path: '/enterprise/terraform', section: 'Enterprise', keywords: ['iac'], enterpriseOnly: true },
  { text: 'IBM Cloud', path: '/enterprise/ibmcloud', section: 'Enterprise', keywords: ['ibm'], enterpriseOnly: true },
  { text: 'AWS Cloud', path: '/enterprise/awscloud', section: 'Enterprise', keywords: ['aws'], enterpriseOnly: true },
  { text: 'Quantum Attestation', path: '/enterprise/quantum-attestation', section: 'Enterprise', keywords: ['attestation'], enterpriseOnly: true },
  { text: 'Modules', path: '/modules', section: 'Enterprise', keywords: ['catalog'], enterpriseOnly: true },
];

const EXTRA_ROUTES: OpsRoute[] = [
  { text: 'Settings', path: '/settings', section: 'Overview', keywords: ['account', 'preferences'] },
  { text: 'Administration', path: '/admin', section: 'Platform', keywords: ['users', 'roles', 'keys'], adminOnly: true },
  { text: 'Demo trail', path: '/demo', section: 'Overview', keywords: ['tour', 'sample'], demoOnly: true },
];

export const PALETTE_ACTIONS: Array<{ id: string; label: string; path: string; keywords: string[] }> = [
  { id: 'scan', label: 'Run scan', path: '/scanner', keywords: ['new', 'website', 'github'] },
  { id: 'critical', label: 'View critical findings', path: '/findings?severity=critical', keywords: ['p0', 'high'] },
  { id: 'cbom', label: 'Open CBOM', path: '/bom', keywords: ['inventory'] },
  { id: 'pqc', label: 'View PQC plan', path: '/migration', keywords: ['quantum'] },
  { id: 'tools', label: 'PATH scanner integrations', path: '/tools', keywords: ['trivy', 'syft'] },
  { id: 'admin', label: 'Manage users', path: '/admin', keywords: ['sso', 'roles', 'keys'] },
  { id: 'report', label: 'Open reports', path: '/analytics', keywords: ['export'] },
];

const ALL_ROUTES = [...OPS_ROUTES, ...EXTRA_ROUTES].sort((a, b) => b.path.length - a.path.length);

const matchRoute = (pathname: string) =>
  ALL_ROUTES.find((route) => pathname === route.path || pathname.startsWith(`${route.path}/`));

export function breadcrumbFor(pathname: string): { label: string; path: string }[] {
  const crumbs: { label: string; path: string }[] = [{ label: 'RivicQ', path: '/dashboard' }];

  if (pathname.startsWith('/assets/')) {
    crumbs.push({ label: 'Discovery', path: '/dashboard' });
    crumbs.push({ label: 'Assets', path: '/assets' });
    crumbs.push({ label: 'Asset', path: pathname });
    return crumbs;
  }

  if (pathname.startsWith('/modules/') && pathname !== '/modules') {
    crumbs.push({ label: 'Enterprise', path: '/dashboard' });
    crumbs.push({ label: 'Modules', path: '/modules' });
    crumbs.push({ label: 'Security module', path: pathname });
    return crumbs;
  }

  const hit = matchRoute(pathname);
  if (hit) {
    if (hit.path !== '/dashboard') crumbs.push({ label: hit.section, path: '/dashboard' });
    crumbs.push({ label: hit.text, path: hit.path });
  }
  return crumbs;
}

export function titleFor(pathname: string, fallback = 'Overview'): string {
  if (pathname.startsWith('/assets/')) return 'Asset';
  if (pathname.startsWith('/modules/') && pathname !== '/modules') return 'Security Module';
  const hit = matchRoute(pathname);
  if (hit) return hit.text;
  return fallback;
}
