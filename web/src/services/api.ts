import axios from 'axios';
import { getAPIBaseURL, Edition } from '../config/editions';
import { isClientDemoToken, DEMO_STORAGE_KEY } from '../demo/constants';
import { demoAwareAdapter } from '../demo/scanDemo';

const api = axios.create({
  baseURL: getAPIBaseURL(),
  headers: {
    'Content-Type': 'application/json',
  },
});

// When a client-side demo session is active (static GitHub Pages, no backend),
// answer CBOM scan endpoints in-browser so the Scanner and Findings stay
// interactive. Everything else still goes to the network fallthrough.
api.defaults.adapter = demoAwareAdapter;

export function syncAPIBaseURL(): void {
  api.defaults.baseURL = getAPIBaseURL();
}

// Bearer credentials live only in this page. Never persist them in web storage.
let currentAccess: string | null = null;
let currentRefresh: string | null = null;

export function setSessionCredentials(access: string | null, refresh?: string | null): void {
  if (!access || isClientDemoToken(access)) {
    currentAccess = null;
    currentRefresh = null;
    return;
  }
  if (access !== currentAccess || refresh !== undefined) currentRefresh = refresh || null;
  currentAccess = access;
}

function acceptsBearer(url: string, baseURL: string): boolean {
  try {
    const allowed = new URL(getAPIBaseURL(), window.location.origin);
    const base = new URL(baseURL, window.location.origin);
    if (base.origin !== allowed.origin || base.pathname !== allowed.pathname) return false;
    if (!/^https?:$/.test(base.protocol) || base.username || base.password) return false;
    if (window.location.protocol === 'https:' && base.protocol !== 'https:') return false;
    if (url.startsWith('//') || url.includes('\\')) return false;
    const target = new URL(axios.getUri({ baseURL: base.href, url }), base);
    const prefix = base.pathname.replace(/\/+$/, '');
    return target.origin === base.origin &&
      (target.pathname === prefix || target.pathname.startsWith(prefix + '/'));
  } catch {
    return false;
  }
}

api.interceptors.request.use((config) => {
  const baseURL = config.baseURL || getAPIBaseURL();
  if (!acceptsBearer(config.url || '', baseURL)) {
    config.headers.delete('Authorization');
  } else if (!config.headers.has('Authorization') && currentAccess) {
    config.headers.Authorization = `Bearer ${currentAccess}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error?.config?.url || '';
    const isAuthCall = /\/auth\/(login|logout|register|mfa|refresh|demo|me|forgot-password|reset-password|providers|editions)/.test(url);
    let demoSession = false;
    try {
      demoSession = !currentAccess && localStorage.getItem(DEMO_STORAGE_KEY) === '1';
    } catch {
      // Treat unavailable storage as a signed-out browser.
    }
    if (error.response?.status === 401 && !isAuthCall && !demoSession) {
      setSessionCredentials(null);
      const base = process.env.PUBLIC_URL || '/platform';
      window.location.href = `${window.location.origin}${base}/login`;
    }
    return Promise.reject(error);
  }
);

export const inventoryService = {
  getAssets: (params?: { category?: string; cloud_provider?: string }) =>
    api.get('/inventory/assets', { params }),
  
  getAsset: (id: string) =>
    api.get(`/inventory/assets/${id}`),
  
  createAsset: (data: any) =>
    api.post('/inventory/assets', data),
  
  updateAsset: (id: string, data: any) =>
    api.put(`/inventory/assets/${id}`, data),
  
  deleteAsset: (id: string) =>
    api.delete(`/inventory/assets/${id}`),
  
  getAssetsByCategory: (category: string) =>
    api.get(`/inventory/assets/category/${category}`),
  
  getAssetsByCloud: (provider: string) =>
    api.get(`/inventory/assets/cloud/${provider}`),
  
  getCryptoAssets: () =>
    api.get('/inventory/crypto'),
  
  scanCryptoAssets: (assetIds: string[]) =>
    api.post('/inventory/crypto/scan', { asset_ids: assetIds }),
  
  getAIAssets: () =>
    api.get('/inventory/ai'),
  
  registerAIModel: (data: any) =>
    api.post('/inventory/ai/models', data),
  
  getHardwareAssets: () =>
    api.get('/inventory/hardware'),
  
  discoverHardware: () =>
    api.post('/inventory/hardware/discover'),
  
  getSoftwareAssets: () =>
    api.get('/inventory/software'),
  
  importSBOM: (data: any) =>
    api.post('/inventory/software/sbom', data),
  
  getInfrastructureAssets: () =>
    api.get('/inventory/infrastructure'),
  
  syncInfrastructure: () =>
    api.post('/inventory/infrastructure/sync'),
  
  getInventorySummary: () =>
    api.get('/inventory/summary'),
  
  exportInventory: (format: string = 'json') =>
    api.get('/inventory/export', { params: { format } }),
};

export const authService = {
  login: async (data: { email: string; password: string; edition?: Edition }) => {
    return api.post('/auth/login', data);
  },

  register: async (data: {
    name: string;
    email: string;
    password: string;
    edition?: Edition;
    first_name?: string;
    last_name?: string;
    organisation?: string;
    job_title?: string;
    country?: string;
    industry?: string;
    organisation_size?: string;
    accept_terms?: boolean;
  }) => {
    return api.post('/auth/register', data);
  },

  verifyMfa: async (data: { email: string; mfa_code: string; mfa_session: string; edition?: Edition }) => {
    return api.post('/auth/mfa/verify', data);
  },

  me: (token?: string) => api.get('/auth/me', token ? { headers: { Authorization: `Bearer ${token}` } } : {}),

  patchMe: (data: { name: string }) => api.patch('/auth/me', data),

  forgotPassword: (email: string) => api.post('/auth/forgot-password', { email }),

  resetPassword: (token: string, password: string) =>
    api.post('/auth/reset-password', { token, password }),

  changePassword: (current_password: string, new_password: string) =>
    api.post('/auth/change-password', { current_password, new_password }),

  mfaSetup: (data?: { password?: string; code?: string }) => api.post('/auth/mfa/setup', data || {}),

  mfaConfirm: (data: { secret?: string; code: string }) =>
    api.post('/auth/mfa/confirm', data),

  mfaDisable: (data: { password: string; code: string } | string) =>
    api.post('/auth/mfa/disable', typeof data === 'string' ? { code: data } : data),

  workspaceUsers: () => api.get('/auth/workspace/users'),

  inviteWorkspaceUser: (data: { name: string; email: string; role: string }) =>
    api.post('/auth/workspace/users/invite', data),

  updateWorkspaceUser: (id: string, data: { role?: string; disabled?: boolean }) =>
    api.patch(`/auth/workspace/users/${id}`, data),

  updateWorkspaceUserRole: (id: string, role: string) =>
    api.patch(`/auth/workspace/users/${id}/role`, { role }),

  acceptInvite: (token: string, password: string) =>
    api.post('/auth/accept-invite', { token, password }),

  editions: () => api.get('/auth/editions'),

  googleLogin: (edition?: Edition) =>
    api.get('/auth/google/login', { params: { edition: edition === 'community' ? 'oss' : edition } }),

  googleExchange: (data: { exchange_code: string; state: string }) =>
    api.post('/auth/google/exchange', data),

  githubExchange: (data: { exchange_code: string; state: string }) =>
    api.post('/auth/github/exchange', data),

  googleStatus: () => api.get('/auth/google/status'),

  githubLogin: (edition?: Edition) =>
    api.get('/auth/github/login', { params: { edition: edition === 'community' ? 'oss' : edition } }),

  githubStatus: () => api.get('/auth/github/status'),

  providers: () => api.get('/auth/providers'),

  logout: () => {
    // Capture both credentials before the provider clears in-memory state.
    if (!currentAccess) return Promise.resolve();
    return api.post('/auth/logout', { refresh_token: currentRefresh }, {
      headers: { Authorization: `Bearer ${currentAccess}` },
    });
  },

  demo: (edition?: Edition) =>
    api.get('/auth/demo', { params: { edition: edition === 'community' ? 'oss' : edition } }),
};

export const complianceService = {
  getFrameworks: () =>
    api.get('/compliance/frameworks'),
  
  createFramework: (data: { framework: string; scope?: string }) =>
    api.post('/compliance/frameworks', data),
  
  getFramework: (id: string) =>
    api.get(`/compliance/frameworks/${id}`),
  
  updateFramework: (id: string, data: any) =>
    api.put(`/compliance/frameworks/${id}`, data),
  
  getControls: (frameworkId: string) =>
    api.get(`/compliance/frameworks/${frameworkId}/controls`),
  
  getComplianceDashboard: (frameworkId: string) =>
    api.get(`/compliance/frameworks/${frameworkId}/dashboard`),
  
  getAllDashboards: () =>
    api.get('/compliance/dashboard'),
  
  scanCompliance: (frameworkId: string) =>
    api.post(`/compliance/frameworks/${frameworkId}/scan`),
  
  getRemediationPlan: (frameworkId: string) =>
    api.post(`/compliance/frameworks/${frameworkId}/remediate`),
  
  getReports: () =>
    api.get('/compliance/reports'),
  
  generateReport: (data: { framework: string; title?: string; format?: string }) =>
    api.post('/compliance/reports/generate', data),
  
  connectDelve: (config: { api_endpoint: string; api_key: string }) =>
    api.post('/compliance/delve/connect', config),
  
  getDelveStatus: () =>
    api.get('/compliance/delve/status'),
  
  syncDelveData: () =>
    api.post('/compliance/delve/sync'),
  
  connectKertos: (config: { api_endpoint: string; api_key: string }) =>
    api.post('/compliance/kertos/connect', config),
  
  getKertosStatus: () =>
    api.get('/compliance/kertos/status'),
  
  syncKertosData: () =>
    api.post('/compliance/kertos/sync'),
  
  getRisks: (params?: { level?: string }) =>
    api.get('/compliance/risks', { params }),
  
  createRisk: (data: any) =>
    api.post('/compliance/risks', data),
  
  updateRisk: (id: string, data: any) =>
    api.put(`/compliance/risks/${id}`, data),
  
  mitigateRisk: (id: string) =>
    api.post(`/compliance/risks/${id}/mitigate`),
};

export const quantumService = {
  getAttestations: (params?: { status?: string }) =>
    api.get('/quantum/attestations', { params }),
  
  createAttestation: (data: any) =>
    api.post('/quantum/attestations', data),
  
  getAttestation: (id: string) =>
    api.get(`/quantum/attestations/${id}`),
  
  verifyAttestation: (id: string) =>
    api.post(`/quantum/attestations/${id}/verify`),
  
  refreshAttestation: (id: string) =>
    api.post(`/quantum/attestations/${id}/refresh`),
  
  getQuantumNetworks: () =>
    api.get('/quantum/networks'),
  
  getQuantumProviders: () =>
    api.get('/quantum/providers'),
  
  getQuantumReadiness: () =>
    api.get('/quantum/readiness'),
  
  getMigrationPlan: () =>
    api.get('/quantum/migration'),
  
  getPQCAlgorithms: () =>
    api.get('/quantum/algorithms'),
  
  migrateAlgorithm: (data: { asset_id: string; source_algorithm: string; target_algorithm: string }) =>
    api.post('/quantum/algorithms/migrate', data),
};

export const cloudService = {
  getCloudAccounts: (params?: { provider?: string }) =>
    api.get('/cloud/accounts', { params }),
  
  addCloudAccount: (data: any) =>
    api.post('/cloud/accounts', data),
  
  updateCloudAccount: (id: string, data: any) =>
    api.put(`/cloud/accounts/${id}`, data),
  
  deleteCloudAccount: (id: string) =>
    api.delete(`/cloud/accounts/${id}`),
  
  syncCloudAccount: (id: string) =>
    api.post(`/cloud/accounts/${id}/sync`),
  
  getCloudResources: (accountId: string) =>
    api.get(`/cloud/accounts/${accountId}/resources`),
  
  getAWSInventory: () =>
    api.get('/cloud/aws/inventory'),
  
  scanAWS: () =>
    api.post('/cloud/aws/scan'),
  
  getGCPInventory: () =>
    api.get('/cloud/gcp/inventory'),
  
  scanGCP: () =>
    api.post('/cloud/gcp/scan'),
  
  getIBMCloudInventory: () =>
    api.get('/cloud/ibm/inventory'),
  
  scanIBMCloud: () =>
    api.post('/cloud/ibm/scan'),
  
  getResourcesSummary: () =>
    api.get('/cloud/resources/summary'),
};

export const cncfService = {
  getTools: (params?: { type?: string }) =>
    api.get('/cncf/tools', { params }),
  
  registerTool: (data: any) =>
    api.post('/cncf/tools', data),
  
  updateTool: (id: string, data: any) =>
    api.put(`/cncf/tools/${id}`, data),
  
  deleteTool: (id: string) =>
    api.delete(`/cncf/tools/${id}`),
  
  getToolMetrics: (id: string) =>
    api.get(`/cncf/tools/${id}/metrics`),
  
  checkToolHealth: (id: string) =>
    api.post(`/cncf/tools/${id}/health`),
  
  getPrometheusIntegration: () =>
    api.get('/cncf/prometheus'),
  
  getGrafanaIntegration: () =>
    api.get('/cncf/grafana'),
  
  getArgoCDIntegration: () =>
    api.get('/cncf/argocd'),
  
  getFluxIntegration: () =>
    api.get('/cncf/flux'),
  
  getIstioIntegration: () =>
    api.get('/cncf/istio'),
  
  getLinkerdIntegration: () =>
    api.get('/cncf/linkerd'),
  
  getCiliumIntegration: () =>
    api.get('/cncf/cilium'),
  
  getK3sIntegration: () =>
    api.get('/cncf/k3s'),
  
  getCNCFDashboard: () =>
    api.get('/cncf/dashboard'),
};

export const terraformService = {
  getResources: (params?: { provider?: string; type?: string }) =>
    api.get('/terraform/resources', { params }),
  
  scanResources: (data?: { workspace?: string; module_path?: string }) =>
    api.post('/terraform/resources/scan', data),
  
  getResource: (id: string) =>
    api.get(`/terraform/resources/${id}`),
  
  updateResource: (id: string, data: any) =>
    api.put(`/terraform/resources/${id}`, data),
  
  getWorkspaces: () =>
    api.get('/terraform/workspaces'),
  
  createWorkspace: (data: any) =>
    api.post('/terraform/workspaces', data),
  
  getWorkspaceState: (id: string) =>
    api.get(`/terraform/workspaces/${id}/state`),
  
  getSecurityFindings: (params?: { severity?: string; provider?: string }) =>
    api.get('/terraform/security-findings', { params }),
  
  getComplianceViolations: (params?: { framework?: string }) =>
    api.get('/terraform/compliance-violations', { params }),
  
  getModules: () =>
    api.get('/terraform/modules'),
  
  scanModules: () =>
    api.post('/terraform/modules/scan'),
  
  detectDrift: (workspace?: string) =>
    api.get('/terraform/drift', { params: { workspace } }),
  
  getPlanHistory: (workspace?: string) =>
    api.get('/terraform/plan-history', { params: { workspace } }),
};

export const cbomService = {
  getReports: () =>
    api.get('/cbom'),
  
  createReport: (data: any) =>
    api.post('/cbom', data),
  
  getReport: (id: string) =>
    api.get(`/cbom/${id}`),
  
  updateReport: (id: string, data: any) =>
    api.put(`/cbom/${id}`, data),
  
  deleteReport: (id: string) =>
    api.delete(`/cbom/${id}`),
  
  scanReport: (id: string) =>
    api.post(`/cbom/${id}/scan`),
  
  attestReport: (id: string) =>
    api.post(`/cbom/${id}/attest`),

  // Headleap CBOM scan: POST /scans triggers a new scan for any target
  triggerScan: (target: string, scanType: string = 'cbom', options: any = {}) =>
    api.post('/scans', { target, scan_type: scanType, ...options }),

  // Get status and results of a running or completed scan
  getScanStatus: (scanId: string) =>
    api.get(`/scans/${scanId}`),

  listScans: () =>
    api.get('/scans'),

  getScanReport: (scanId: string) =>
    api.get(`/scans/${scanId}/report`),

  getScanFindings: () =>
    api.get('/scans/findings'),

  getScanQBOM: (scanId: string) =>
    api.get(`/scans/${scanId}/qbom`),

  getScanIntelligence: (scanId: string) =>
    api.get(`/scans/${scanId}/intelligence`),

  getScanQiskit: (scanId: string) =>
    api.get(`/scans/${scanId}/qiskit`),

  getScanCycloneDX: (scanId: string) =>
    api.get(`/scans/${scanId}/cyclonedx`),

  getArchitecture: () =>
    api.get('/architecture'),

  getHardwareCatalog: () =>
    api.get('/hardware/catalog'),

  getPolicies: () =>
    api.get('/policies'),

  getNormalizedFindings: () =>
    api.get('/findings'),

  // Get CBOM for a specific asset
  getAssetBOM: (assetId: string) =>
    api.get(`/assets/${assetId}/bom`),
};

export const bomService = {
  getFramework: () => api.get('/bom/framework'),
  getPipeline: () => api.get('/bom/pipeline'),
  getUnified: (scanId?: string) => api.get('/bom/unified', { params: scanId ? { scan_id: scanId } : undefined }),
  getGovernance: () => api.get('/governance/controls'),
  getChecklists: () => api.get('/governance/checklists'),
  getHsm: () => api.get('/hsm/status'),
  getQuantum: () => api.get('/quantum/status'),
  getApiSecurity: () => api.get('/security/api'),
  getAiSecurity: () => api.get('/security/ai'),
};

export const benchmarkService = {
  getSummary: () => api.get('/benchmarks'),
};

export const securityService = {
  getEvents: () =>
    api.get('/security/events'),
  
  createEvent: (data: any) =>
    api.post('/security/events', data),
  
  resolveEvent: (id: string) =>
    api.put(`/security/events/${id}/resolve`),
  
  getThreatIntelligence: () =>
    api.get('/security/threats'),
  
  mlSecurityScan: (data: any) =>
    api.post('/security/ml-scan', data),
};

export const cspmService = {
  getOverview: () => api.get('/cspm/overview'),
};

export const postureService = {
  getOverview: () => api.get('/cspm/overview'),
  getAccounts: (params?: { provider?: string }) => api.get('/cloud/accounts', { params }),
  getResourcesSummary: () => api.get('/cloud/resources/summary'),
  getSecurityEvents: () => api.get('/security/events'),
  getThreatIntelligence: () => api.get('/security/threats'),
  getConformancePacks: () => api.get('/compliance/dashboard'),
};

export const ecosystemService = {
  getTools: () => api.get('/ecosystem/tools'),
  getTool: (id: string) => api.get(`/ecosystem/tools/${id}`),
  getCategories: () => api.get('/ecosystem/categories'),
};

export const intelligenceService = {
  getTools: () => api.get('/intelligence/tools'),
};

export const coreService = {
  getStatus: (edition?: string) => api.get('/core/status', { params: { edition } }),
  getServices: () => api.get('/core/services'),
  checkIntegration: (name: string) => api.get(`/core/integrations/${name}`),
};

export const analyticsService = {
  getReports: () => api.get('/analytics/reports'),
  getInsights: () => api.post('/analytics/insights'),
  getForecasts: () => api.get('/analytics/forecasts'),
};

export const aiService = {
  analyze: (data: { context: string; target_id?: string; query?: string }) =>
    api.post('/ai/analyze', data),
  status: () => api.get('/ai/status'),
};

export const gitHubScanService = {
  scanRepos: (repos: string[], scanType?: string, deepScan?: boolean) =>
    api.post('/github/scan', { repos, scan_type: scanType, deep_scan: deepScan }),
  listRepos: (org?: string) => api.get('/github/repos', { params: { org } }),
  listScans: () => api.get('/github/scans'),
  getScanStatus: (id: string) => api.get(`/github/scans/${id}`),
  compareScans: (id: string, against: string) =>
    api.get(`/github/scans/${id}/compare`, { params: { against } }),
};

export default api;

// IBM Cloud HPCS
export const ibmCloudService = {
  getHPCSStatus: () => api.get('/enterprise/ibm/hpcs/status'),
  getKeyInventory: () => api.get('/enterprise/ibm/hpcs/keys'),
  getObjectStorageBuckets: () => api.get('/enterprise/ibm/cos/buckets'),
  attestKey: (keyId: string) => api.post(`/enterprise/ibm/hpcs/keys/${keyId}/attest`),
};

// AWS HSM
export const awsCloudService = {
  getCloudHSMStatus: () => api.get('/enterprise/aws/cloudhsm/status'),
  getKMSKeys: () => api.get('/enterprise/aws/kms/keys'),
  getCloudTrailAudit: () => api.get('/enterprise/aws/cloudtrail/crypto-events'),
};

// Quantum Attestation (enterprise extended)
export const quantumAttestationService = {
  getQuantumRiskAssessment: () => api.get('/enterprise/quantum/assessment'),
  scanForPQCAlgorithms: (assetIds: string[]) => api.post('/enterprise/quantum/scan', { asset_ids: assetIds }),
  getAttestationReport: (assetId: string) => api.get(`/enterprise/quantum/attest/${assetId}`),
  getMigrationRoadmap: () => api.get('/enterprise/quantum/migration-roadmap'),
  exportQuantumSafeBOM: (assetId: string) => api.get(`/enterprise/quantum/bom/${assetId}/export`),
};

// GCP Cloud
export const gcpService = {
  getCloudKMSKeys: () => api.get('/enterprise/gcp/kms/keys'),
  getGKEWorkloads: () => api.get('/enterprise/gcp/gke/workloads'),
  getHSMKeyRings: () => api.get('/enterprise/gcp/hsm/keyrings'),
};

// Enterprise integrations (connector registry, Vanta, IBM Key Protect, IBM QRadar)
export const integrationService = {
  catalog: () => api.get('/integrations/catalog'),
  summary: () => api.get('/integrations/summary'),
  connectors: () => api.get('/integrations/connectors'),
  connector: (id: string) => api.get(`/integrations/connectors/${id}`),
  createConnector: (data: any) => api.post('/integrations/connectors', data),
  updateConnector: (id: string, data: any) => api.patch(`/integrations/connectors/${id}`, data),
  deleteConnector: (id: string) => api.delete(`/integrations/connectors/${id}`),
  testConnector: (id: string) => api.post(`/integrations/connectors/${id}/test`),
  syncConnector: (id: string, options?: { force?: boolean }) =>
    api.post(`/integrations/connectors/${id}/sync`, options || {}),
  awsSetup: () => api.get('/integrations/aws/setup'),
  connectorReport: (id: string) => api.get(`/integrations/connectors/${id}/report`),
  connectorRuns: (id: string, params?: { limit?: number }) =>
    api.get(`/integrations/connectors/${id}/runs`, { params }),
  exchangeOAuthCode: (id: string, data: { code: string; source_id?: string; redirect_uri?: string }) =>
    api.post(`/integrations/connectors/${id}/oauth/exchange`, data),
};

export const adminService = {
  auditEvents: (params?: { days?: number }) =>
    api.get('/audit/events', { params }),
  apiKeys: () => api.get('/api-keys'),
  createApiKey: (data: { name: string; role?: string }) =>
    api.post('/api-keys', data),
  webhooks: () => api.get('/webhooks'),
  createWebhook: (data: { name: string; url: string; events: string[] }) =>
    api.post('/webhooks', data),
  ssoProviders: () => api.get('/sso/providers'),
  configureSaml: (data: { entity_id: string; acs_url: string; idp_metadata: string; enabled: boolean }) =>
    api.post('/sso/saml', data),
};

export const platformService = {
  status: () => api.get('/platform/status'),
  plans: () => api.get('/platform/plans'),
  funnel: () => api.get('/platform/funnel'),
  contacts: () => api.get('/platform/contacts'),
  createLead: (data: { name: string; email: string; company: string; intent: string; source?: string }) =>
    api.post('/leads', data),
  leads: () => api.get('/leads'),
  opportunities: () => api.get('/opportunities'),
  ibm: () => api.get('/ibm'),
  billingStatus: () => api.get('/billing/status'),
  checkout: (data: { plan_id: string; email?: string }) => api.post('/billing/checkout', data),
};
