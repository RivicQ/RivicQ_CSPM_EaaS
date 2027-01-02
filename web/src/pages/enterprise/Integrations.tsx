import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  AlertTitle,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  FormGroup,
  Grid,
  InputLabel,
  LinearProgress,
  Link,
  MenuItem,
  Select,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  Add,
  CheckCircle,
  Delete,
  Edit,
  Extension,
  History,
  Key,
  Refresh,
  Science,
  Sync,
  Warning,
} from '@mui/icons-material';
import PageFrame from '../../components/PageFrame';
import { integrationService } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { isAdminRole, roleAtLeast } from '../../auth/roles';
import { safeHttpsUrl } from '../../utils/safeUrl';
import PostureReportDialog from '../../components/PostureReportDialog';

type ProviderStatus = 'implemented' | 'legacy' | 'planned' | 'blocked';

interface CatalogProvider {
  id: string;
  name: string;
  vendor: string;
  category: string;
  status: ProviderStatus;
  auth: string;
  summary: string;
  docs_url: string;
  capabilities: string[];
  data: string[];
  requires: string[];
  notes?: string[];
  configured: number;
}

interface ConnectorConfig {
  scopes?: string[];
  resource_ids?: Record<string, string>;
  external_url_base?: string;
  owner?: string;
  assignees?: string[];
  source_id?: string;
  redirect_uri?: string;
  region?: string;
  instance_id?: string;
  iam_url?: string;
  api_version?: string;
  role_arn?: string;
  regions?: string[];
}

interface Connector {
  id: string;
  provider: string;
  provider_name?: string;
  name: string;
  environment: string;
  base_url: string;
  config: ConnectorConfig;
  status: string;
  credential_set: boolean;
  credential_hint?: string;
  oauth_authorized: boolean;
  last_test_at?: string;
  last_test_status?: string;
  last_test_message?: string;
  last_sync_at?: string;
  last_sync_status?: string;
  last_sync_error?: string;
  token_expires_at?: string;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

interface IntegrationSummary {
  connectors_total: number;
  connectors_active: number;
  by_provider: Record<string, number>;
  sync_runs_total: number;
  last_sync_completed_at?: string | null;
  providers_available: number;
  providers_implemented: number;
  credential_key_configured: boolean;
}

interface SyncRun {
  id: string;
  connector_id: string;
  resource_type: string;
  status: string;
  payload_hash?: string;
  resource_count: number;
  attempts: number;
  http_status?: number;
  error?: string;
  started_at: string;
  completed_at?: string;
}

interface AwsSetup {
  policy: unknown;
  external_id: string;
  role_supported: boolean;
  trust_policy?: unknown;
}

type Notice = { severity: 'success' | 'info' | 'warning' | 'error'; message: string };

const STATUS_META: Record<string, { label: string; color: 'success' | 'warning' | 'error' | 'default' | 'info' }> = {
  implemented: { label: 'Available', color: 'success' },
  legacy: { label: 'Legacy route', color: 'info' },
  planned: { label: 'Planned', color: 'default' },
  blocked: { label: 'Blocked', color: 'warning' },
  active: { label: 'Active', color: 'success' },
  disabled: { label: 'Disabled', color: 'default' },
  success: { label: 'Success', color: 'success' },
  failed: { label: 'Failed', color: 'error' },
  unchanged: { label: 'Unchanged', color: 'info' },
  skipped: { label: 'Skipped', color: 'warning' },
  partial: { label: 'Partial', color: 'warning' },
};

const VANTA_RESOURCE_FIELDS: Array<{ key: string; label: string; privateOnly?: boolean }> = [
  { key: 'security_task', label: 'Security tasks (security_task)' },
  { key: 'vulnerable_component', label: 'Vulnerable components (vulnerable_component)' },
  { key: 'package_vulnerability_connectors', label: 'Package vulnerabilities (package_vulnerability_connectors)' },
  { key: 'secret', label: 'Secrets (secret)' },
  { key: 'custom_resource', label: 'Custom resources (custom_resource)', privateOnly: true },
];

const VANTA_SCOPES: Array<{ value: string; label: string; helper: string; locked?: boolean }> = [
  { value: 'connectors.self:write-resource', label: 'Write resources', helper: 'Required to PUT resources into Vanta.', locked: true },
  { value: 'connectors.self:read-resource', label: 'Read resources', helper: 'Lets RivicQ read back what Vanta stores.' },
  { value: 'self:write-document', label: 'Write documents', helper: 'Optional; only needed for document sync (not used today).' },
  { value: 'self:read-document', label: 'Read documents', helper: 'Optional; broadens access to Vanta documents.' },
];

const apiErrorMessage = (error: unknown, fallback: string): string => {
  const e = error as any;
  return e?.response?.data?.message || e?.response?.data?.error || e?.message || fallback;
};

const formatDate = (value?: string | null): string => {
  if (!value) return 'Never';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  return d.toLocaleString();
};

const truncateMiddle = (value: string, max = 42): string => {
  if (!value) return '';
  if (value.length <= max) return value;
  return `${value.slice(0, max - 12)}…${value.slice(-10)}`;
};

const statusChip = (status?: string) => {
  const meta = STATUS_META[(status || '').toLowerCase()] || { label: status || 'Unknown', color: 'default' as const };
  return <Chip size="small" label={meta.label} color={meta.color} variant={meta.color === 'default' ? 'outlined' : 'filled'} />;
};

const SummaryCard: React.FC<{ label: string; value: React.ReactNode; helper?: string }> = ({ label, value, helper }) => (
  <Card variant="outlined" sx={{ height: '100%' }}>
    <CardContent>
      <Typography variant="overline" color="text.secondary">{label}</Typography>
      <Typography variant="h4" fontWeight={700}>{value}</Typography>
      {helper && <Typography variant="caption" color="text.secondary">{helper}</Typography>}
    </CardContent>
  </Card>
);

/* ------------------------------------------------------------------ */
/* Connector form dialog                                               */
/* ------------------------------------------------------------------ */

interface FormState {
  provider: string;
  name: string;
  environment: string;
  baseUrl: string;
  clientId: string;
  clientSecret: string;
  apiKey: string;
  instanceId: string;
  region: string;
  iamUrl: string;
  host: string;
  secToken: string;
  apiVersion: string;
  awsAccess: 'key' | 'role';
  accessKeyId: string;
  secretAccessKey: string;
  roleArn: string;
  regions: string;
  externalUrlBase: string;
  owner: string;
  assignees: string;
  sourceId: string;
  redirectUri: string;
  scopes: string[];
  resourceIds: Record<string, string>;
  enabled: boolean;
}

const defaultFormState = (provider: string): FormState => ({
  provider,
  name: '',
  environment: 'private',
  baseUrl: '',
  clientId: '',
  clientSecret: '',
  apiKey: '',
  instanceId: '',
  region: '',
  iamUrl: '',
  host: '',
  secToken: '',
  apiVersion: '',
  awsAccess: 'key',
  accessKeyId: '',
  secretAccessKey: '',
  roleArn: '',
  regions: '',
  externalUrlBase: 'https://rivicq.com',
  owner: '',
  assignees: '',
  sourceId: '',
  redirectUri: '',
  scopes: ['connectors.self:write-resource', 'connectors.self:read-resource'],
  resourceIds: {},
  enabled: true,
});

const formStateFromConnector = (c: Connector): FormState => {
  const cfg = c.config || {};
  return {
    ...defaultFormState(c.provider),
    name: c.name,
    environment: c.environment || 'private',
    baseUrl: c.base_url || '',
    instanceId: cfg.instance_id || '',
    region: cfg.region || '',
    iamUrl: cfg.iam_url || '',
    host: c.provider === 'ibm_qradar' ? c.base_url || '' : '',
    apiVersion: cfg.api_version || '',
    awsAccess: cfg.role_arn ? 'role' : 'key',
    roleArn: cfg.role_arn || '',
    regions: (cfg.regions || []).join(', '),
    externalUrlBase: cfg.external_url_base || 'https://rivicq.com',
    owner: cfg.owner || '',
    assignees: (cfg.assignees || []).join(', '),
    sourceId: cfg.source_id || '',
    redirectUri: cfg.redirect_uri || '',
    scopes: cfg.scopes && cfg.scopes.length ? cfg.scopes : defaultFormState('vanta').scopes,
    resourceIds: { ...(cfg.resource_ids || {}) },
    enabled: c.status !== 'disabled',
  };
};

const AwsFields: React.FC<{
  form: FormState;
  update: <K extends keyof FormState>(key: K, value: FormState[K]) => void;
  isEdit: boolean;
  hint?: string;
}> = ({ form, update, isEdit, hint }) => {
  const [setup, setSetup] = useState<AwsSetup | null>(null);
  const [setupError, setSetupError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    integrationService.awsSetup()
      .then((res) => { if (!cancelled) setSetup(res.data); })
      .catch((e) => { if (!cancelled) setSetupError(apiErrorMessage(e, 'Could not load the read-only policy.')); });
    return () => { cancelled = true; };
  }, []);

  const byRole = form.awsAccess === 'role';
  return (
    <>
      <Grid item xs={12} md={6}>
        <FormControl fullWidth size="small">
          <InputLabel id="aws-access-label">Access</InputLabel>
          <Select
            labelId="aws-access-label"
            label="Access"
            value={form.awsAccess}
            onChange={(e) => update('awsAccess', e.target.value as FormState['awsAccess'])}
          >
            <MenuItem value="key">Access key of a read-only user</MenuItem>
            <MenuItem value="role" disabled={!setup?.role_supported && !byRole}>
              IAM role{setup && !setup.role_supported ? ' (this server does not run in AWS)' : ''}
            </MenuItem>
          </Select>
        </FormControl>
      </Grid>
      <Grid item xs={12} md={6}>
        <TextField
          label="Regions (optional)"
          value={form.regions}
          onChange={(e) => update('regions', e.target.value)}
          placeholder="eu-west-1, us-east-1"
          helperText="Blank scans every enabled region. S3 buckets are always checked in all regions."
          fullWidth
          size="small"
        />
      </Grid>
      {byRole ? (
        <Grid item xs={12}>
          <TextField
            label="Role ARN"
            value={form.roleArn}
            onChange={(e) => update('roleArn', e.target.value)}
            placeholder="arn:aws:iam::123456789012:role/RivicQReadOnly"
            fullWidth
            size="small"
            required
          />
        </Grid>
      ) : (
        <>
          <Grid item xs={12} md={6}>
            <TextField
              label="Access key ID"
              value={form.accessKeyId}
              onChange={(e) => update('accessKeyId', e.target.value)}
              placeholder={isEdit ? 'Leave blank to keep the stored key' : 'AKIA…'}
              helperText={isEdit ? `Stored: ${hint || 'set'}` : undefined}
              autoComplete="off"
              fullWidth
              size="small"
              required={!isEdit}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              label="Secret access key"
              type="password"
              value={form.secretAccessKey}
              onChange={(e) => update('secretAccessKey', e.target.value)}
              helperText="Stored encrypted; never returned by the API."
              autoComplete="new-password"
              fullWidth
              size="small"
              required={!isEdit}
            />
          </Grid>
        </>
      )}
      <Grid item xs={12}>
        <Alert severity="info" sx={{ '& .MuiAlert-message': { width: '100%', minWidth: 0 } }}>
          Never use the keys of your root user or an administrator. In AWS, attach only the policy below to a new
          {byRole ? ' role' : ' user'}. It can list and describe settings, and cannot change anything or read your data.
          {setupError && <Typography variant="body2" color="error.main" sx={{ mt: 1 }}>{setupError}</Typography>}
          {setup && <JsonBlock label="Read-only policy" value={setup.policy} />}
          {byRole && setup?.trust_policy !== undefined && <JsonBlock label="Trust policy for the role" value={setup.trust_policy} />}
        </Alert>
      </Grid>
    </>
  );
};

const JsonBlock: React.FC<{ label: string; value: unknown }> = ({ label, value }) => {
  const [copyLabel, setCopyLabel] = useState('Copy');
  const text = JSON.stringify(value, null, 2);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyLabel('Copied');
    } catch {
      setCopyLabel('Copy failed, select the text');
    }
    window.setTimeout(() => setCopyLabel('Copy'), 3000);
  };
  return (
    <Box sx={{ mt: 1.5 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="subtitle2">{label}</Typography>
        <Button size="small" color="inherit" onClick={copy}>{copyLabel}</Button>
      </Stack>
      <Box component="pre" sx={{ m: 0, maxHeight: 180, overflow: 'auto', fontSize: '0.75rem' }}>{text}</Box>
    </Box>
  );
};

interface ConnectorDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  providerId: string;
  connector?: Connector;
  providers: CatalogProvider[];
  onClose: () => void;
  onSaved: (notice: Notice) => void;
}

const ConnectorDialog: React.FC<ConnectorDialogProps> = ({ open, mode, providerId, connector, providers, onClose, onSaved }) => {
  const [form, setForm] = useState<FormState>(defaultFormState(providerId));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (mode === 'edit' && connector) {
      setForm(formStateFromConnector(connector));
    } else {
      setForm(defaultFormState(providerId || 'vanta'));
    }
  }, [open, mode, connector, providerId]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const provider = form.provider;
  const isEdit = mode === 'edit';
  const implementedProviders = providers.filter((p) => p.status === 'implemented');
  const editable = implementedProviders.some((p) => p.id === provider);

  const submit = async () => {
    setError(null);
    if (!form.name.trim()) {
      setError('Connector name is required.');
      return;
    }
    if (!editable) {
      setError('This provider has no adapter in this build and cannot be configured.');
      return;
    }
    const payload: Record<string, any> = {
      provider,
      name: form.name.trim(),
    };
    if (provider === 'vanta') {
      if (!isEdit && (!form.clientId.trim() || !form.clientSecret.trim())) {
        setError('Client ID and client secret are required.');
        return;
      }
      const external = form.externalUrlBase.trim() || 'https://rivicq.com';
      if (!external.startsWith('https://')) {
        setError('External URL base must be an https:// URL.');
        return;
      }
      payload.environment = form.environment;
      payload.base_url = form.baseUrl.trim();
      payload.client_id = form.clientId.trim();
      if (form.clientSecret.trim()) payload.client_secret = form.clientSecret.trim();
      payload.scopes = form.scopes;
      payload.external_url_base = external;
      payload.owner = form.owner.trim();
      payload.assignees = form.assignees.split(',').map((s) => s.trim()).filter(Boolean);
      payload.source_id = form.sourceId.trim();
      payload.redirect_uri = form.redirectUri.trim();
      const resourceIds: Record<string, string> = {};
      VANTA_RESOURCE_FIELDS.forEach(({ key, privateOnly }) => {
        if (privateOnly && form.environment === 'public') return;
        const value = (form.resourceIds[key] || '').trim();
        if (value) resourceIds[key] = value;
      });
      payload.resource_ids = resourceIds;
    } else if (provider === 'ibm_key_protect') {
      if (!isEdit && (!form.apiKey.trim() || !form.instanceId.trim())) {
        setError('API key and instance ID are required.');
        return;
      }
      if (form.apiKey.trim()) payload.api_key = form.apiKey.trim();
      payload.instance_id = form.instanceId.trim();
      payload.region = form.region.trim();
      payload.base_url = form.baseUrl.trim();
      payload.iam_url = form.iamUrl.trim();
    } else if (provider === 'ibm_qradar') {
      if (!isEdit && (!form.host.trim() || !form.secToken.trim())) {
        setError('QRadar host and SEC token are required.');
        return;
      }
      payload.host = form.host.trim();
      if (form.secToken.trim()) payload.sec_token = form.secToken.trim();
      payload.api_version = form.apiVersion.trim();
    } else if (provider === 'aws') {
      const accessKeyId = form.accessKeyId.trim();
      const secretAccessKey = form.secretAccessKey.trim();
      const hasStoredKey = isEdit && !connector?.config?.role_arn;
      if (form.awsAccess === 'role') {
        if (!form.roleArn.trim()) {
          setError('Role ARN is required.');
          return;
        }
        payload.role_arn = form.roleArn.trim();
      } else {
        if (!(accessKeyId && secretAccessKey) && !(hasStoredKey && !accessKeyId && !secretAccessKey)) {
          setError('Access key ID and secret access key are both required.');
          return;
        }
        if (accessKeyId) {
          payload.access_key_id = accessKeyId;
          payload.secret_access_key = secretAccessKey;
        }
      }
      payload.regions = form.regions.split(',').map((s) => s.trim()).filter(Boolean);
    }
    if (isEdit) payload.status = form.enabled ? 'active' : 'disabled';

    setSaving(true);
    try {
      if (isEdit && connector) {
        await integrationService.updateConnector(connector.id, payload);
        onSaved({ severity: 'success', message: `Connector "${payload.name}" updated.` });
      } else {
        await integrationService.createConnector(payload);
        onSaved({ severity: 'success', message: `Connector "${payload.name}" created. Run "Test" to verify credentials.` });
      }
      onClose();
    } catch (e) {
      setError(apiErrorMessage(e, 'Failed to save connector.'));
    } finally {
      setSaving(false);
    }
  };

  const credPlaceholder = isEdit ? 'Leave blank to keep the stored credential' : '';

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle>{isEdit ? `Edit ${connector?.name || 'connector'}` : 'Add integration connector'}</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Grid container spacing={2} sx={{ pt: 0.5 }}>
          <Grid item xs={12} md={6}>
            <FormControl fullWidth size="small" disabled={isEdit}>
              <InputLabel>Provider</InputLabel>
              <Select label="Provider" value={provider} onChange={(e) => setForm(defaultFormState(e.target.value))}>
                {implementedProviders.map((p) => (
                  <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              label="Connector name"
              value={form.name}
              onChange={(e) => update('name', e.target.value)}
              fullWidth
              size="small"
              required
            />
          </Grid>

          {provider === 'vanta' && (
            <>
              <Grid item xs={12} md={4}>
                <FormControl fullWidth size="small">
                  <InputLabel>Environment</InputLabel>
                  <Select label="Environment" value={form.environment} onChange={(e) => update('environment', e.target.value)}>
                    <MenuItem value="private">Private integration</MenuItem>
                    <MenuItem value="public">Public (marketplace) integration</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  label="Vanta API base URL"
                  value={form.baseUrl}
                  onChange={(e) => update('baseUrl', e.target.value)}
                  placeholder="https://api.vanta.com"
                  helperText="Leave blank for the default Vanta API host."
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  label="External URL base"
                  value={form.externalUrlBase}
                  onChange={(e) => update('externalUrlBase', e.target.value)}
                  helperText="Must be https://; links in Vanta point here."
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  label="Client ID"
                  value={form.clientId}
                  onChange={(e) => update('clientId', e.target.value)}
                  fullWidth
                  size="small"
                  required={!isEdit}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  label="Client secret"
                  type="password"
                  value={form.clientSecret}
                  onChange={(e) => update('clientSecret', e.target.value)}
                  placeholder={credPlaceholder}
                  helperText={isEdit ? `Stored: ${connector?.credential_hint || 'set'}` : 'Stored encrypted; never returned by the API.'}
                  fullWidth
                  size="small"
                  required={!isEdit}
                />
              </Grid>

              {form.environment === 'public' && (
                <>
                  <Grid item xs={12}>
                    <Alert severity="info">
                      Public integrations are distributed through Vanta&apos;s marketplace and require Vanta partner approval.
                      After saving, complete the OAuth authorization code exchange. Public integrations never send custom resources.
                    </Alert>
                  </Grid>
                  <Grid item xs={12} md={6}>
                    <TextField
                      label="Source ID"
                      value={form.sourceId}
                      onChange={(e) => update('sourceId', e.target.value)}
                      helperText="The source_id sent on the initial authorize redirect."
                      fullWidth
                      size="small"
                    />
                  </Grid>
                  <Grid item xs={12} md={6}>
                    <TextField
                      label="Redirect URI"
                      value={form.redirectUri}
                      onChange={(e) => update('redirectUri', e.target.value)}
                      placeholder="https://app.rivicq.com/oauth/callback"
                      fullWidth
                      size="small"
                    />
                  </Grid>
                </>
              )}

              <Grid item xs={12} md={4}>
                <TextField
                  label="Owner for secret resources"
                  value={form.owner}
                  onChange={(e) => update('owner', e.target.value)}
                  helperText="Vanta requires an owner on secret resources; secret findings are skipped without one."
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid item xs={12} md={8}>
                <TextField
                  label="Task assignees"
                  value={form.assignees}
                  onChange={(e) => update('assignees', e.target.value)}
                  helperText="Comma-separated Vanta user emails for security tasks."
                  fullWidth
                  size="small"
                />
              </Grid>

              <Grid item xs={12}>
                <Typography variant="subtitle2" gutterBottom>Build Integrations scopes</Typography>
                <FormGroup row>
                  {VANTA_SCOPES.map((scope) => {
                    const checked = form.scopes.includes(scope.value);
                    return (
                      <FormControlLabel
                        key={scope.value}
                        sx={{ width: { xs: '100%', md: '50%' }, mr: 0 }}
                        control={
                          <Checkbox
                            size="small"
                            checked={checked}
                            disabled={scope.locked}
                            onChange={(e) => {
                              if (scope.locked) return;
                              update(
                                'scopes',
                                e.target.checked
                                  ? Array.from(new Set([...form.scopes, scope.value]))
                                  : form.scopes.filter((s) => s !== scope.value),
                              );
                            }}
                          />
                        }
                        label={
                          <Box>
                            <Typography variant="body2">{scope.label}</Typography>
                            <Typography variant="caption" color="text.secondary">{scope.helper}</Typography>
                          </Box>
                        }
                      />
                    );
                  })}
                </FormGroup>
                <Typography variant="caption" color="text.secondary">
                  Only Build Integrations scopes are requested; Manage Vanta and Auditor scopes are never used.
                </Typography>
              </Grid>

              <Grid item xs={12}>
                <Divider sx={{ mb: 2 }} />
                <Typography variant="subtitle2" gutterBottom>Vanta resource IDs</Typography>
                <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1.5 }}>
                  Each Vanta resource type is registered in the Vanta Developer Console and has its own resourceId.
                  Leave a type blank to skip it. Sync is state-of-world per type and is refused when there are no findings.
                </Typography>
                <Grid container spacing={2}>
                  {VANTA_RESOURCE_FIELDS.filter((f) => !(f.privateOnly && form.environment === 'public')).map((field) => (
                    <Grid item xs={12} md={6} key={field.key}>
                      <TextField
                        label={field.label}
                        value={form.resourceIds[field.key] || ''}
                        onChange={(e) => update('resourceIds', { ...form.resourceIds, [field.key]: e.target.value })}
                        placeholder="Vanta resourceId"
                        fullWidth
                        size="small"
                      />
                    </Grid>
                  ))}
                </Grid>
                {form.environment === 'public' && (
                  <Typography variant="caption" color="text.secondary">
                    custom_resource is not available for public integrations.
                  </Typography>
                )}
              </Grid>
            </>
          )}

          {provider === 'ibm_key_protect' && (
            <>
              <Grid item xs={12} md={6}>
                <TextField
                  label="IBM Cloud API key"
                  type="password"
                  value={form.apiKey}
                  onChange={(e) => update('apiKey', e.target.value)}
                  placeholder={credPlaceholder}
                  helperText={isEdit ? `Stored: ${connector?.credential_hint || 'set'}` : 'Stored encrypted; never returned by the API.'}
                  fullWidth
                  size="small"
                  required={!isEdit}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  label="Instance ID"
                  value={form.instanceId}
                  onChange={(e) => update('instanceId', e.target.value)}
                  fullWidth
                  size="small"
                  required
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  label="Region"
                  value={form.region}
                  onChange={(e) => update('region', e.target.value)}
                  placeholder="us-south"
                  helperText="Used to derive https://<region>.kms.cloud.ibm.com when no base URL is set."
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  label="Key Protect base URL (optional)"
                  value={form.baseUrl}
                  onChange={(e) => update('baseUrl', e.target.value)}
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  label="IAM URL (optional)"
                  value={form.iamUrl}
                  onChange={(e) => update('iamUrl', e.target.value)}
                  placeholder="https://iam.cloud.ibm.com"
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid item xs={12}>
                <Alert severity="info">
                  Read-only key metadata (algorithm, state, rotation, key ring). Key material is never requested or stored by this connector.
                </Alert>
              </Grid>
            </>
          )}

          {provider === 'ibm_qradar' && (
            <>
              <Grid item xs={12} md={6}>
                <TextField
                  label="QRadar console host"
                  value={form.host}
                  onChange={(e) => update('host', e.target.value)}
                  placeholder="https://qradar.example.com"
                  helperText="Scheme is added as https:// when omitted."
                  fullWidth
                  size="small"
                  required
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  label="SEC token"
                  type="password"
                  value={form.secToken}
                  onChange={(e) => update('secToken', e.target.value)}
                  placeholder={credPlaceholder}
                  helperText={isEdit ? `Stored: ${connector?.credential_hint || 'set'}` : 'Stored encrypted; never returned by the API.'}
                  fullWidth
                  size="small"
                  required={!isEdit}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  label="REST API version"
                  value={form.apiVersion}
                  onChange={(e) => update('apiVersion', e.target.value)}
                  placeholder="19.0"
                  helperText="Sent as the Version header; defaults to 19.0."
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid item xs={12}>
                <Alert severity="info">
                  Read-only offense metadata. AQL queries, log source payloads and raw events are not fetched.
                </Alert>
              </Grid>
            </>
          )}

          {provider === 'aws' && (
            <AwsFields form={form} update={update} isEdit={isEdit} hint={connector?.credential_hint} />
          )}

          {isEdit && (
            <Grid item xs={12}>
              <FormControlLabel
                control={<Checkbox checked={form.enabled} onChange={(e) => update('enabled', e.target.checked)} />}
                label="Connector enabled (unchecked connectors cannot be tested or synchronized)"
              />
            </Grid>
          )}
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={saving || !editable}>
          {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Create connector'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

/* ------------------------------------------------------------------ */
/* OAuth code exchange dialog (public Vanta integrations)              */
/* ------------------------------------------------------------------ */

const OAuthDialog: React.FC<{ connector: Connector | null; onClose: () => void; onDone: (notice: Notice) => void }> = ({ connector, onClose, onDone }) => {
  const [code, setCode] = useState('');
  const [sourceId, setSourceId] = useState('');
  const [redirectUri, setRedirectUri] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!connector) return;
    setCode('');
    setError(null);
    setSourceId(connector.config?.source_id || '');
    setRedirectUri(connector.config?.redirect_uri || '');
  }, [connector]);

  const submit = async () => {
    if (!connector) return;
    setError(null);
    if (!code.trim()) {
      setError('The authorization code is required.');
      return;
    }
    setSaving(true);
    try {
      await integrationService.exchangeOAuthCode(connector.id, {
        code: code.trim(),
        source_id: sourceId.trim() || undefined,
        redirect_uri: redirectUri.trim() || undefined,
      });
      onDone({ severity: 'success', message: `${connector.name}: Vanta authorization completed. Tokens are stored encrypted.` });
      onClose();
    } catch (e) {
      setError(apiErrorMessage(e, 'Vanta authorization code exchange failed.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!connector} onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Complete Vanta OAuth authorization</DialogTitle>
      <DialogContent dividers>
        <Alert severity="info" sx={{ mb: 2 }}>
          Paste the authorization code from the Vanta install/authorize redirect. Codes are short-lived; exchange immediately.
        </Alert>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          <TextField label="Authorization code" value={code} onChange={(e) => setCode(e.target.value)} fullWidth size="small" required />
          <TextField
            label="Source ID"
            value={sourceId}
            onChange={(e) => setSourceId(e.target.value)}
            helperText="Must match the source_id sent on the initial authorize redirect."
            fullWidth
            size="small"
          />
          <TextField
            label="Redirect URI"
            value={redirectUri}
            onChange={(e) => setRedirectUri(e.target.value)}
            fullWidth
            size="small"
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={saving}>{saving ? 'Exchanging…' : 'Exchange code'}</Button>
      </DialogActions>
    </Dialog>
  );
};

/* ------------------------------------------------------------------ */
/* Sync history dialog                                                 */
/* ------------------------------------------------------------------ */

const RunHistoryDialog: React.FC<{ connector: Connector | null; onClose: () => void }> = ({ connector, onClose }) => {
  const [runs, setRuns] = useState<SyncRun[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!connector) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    integrationService.connectorRuns(connector.id, { limit: 100 })
      .then((res) => {
        if (!cancelled) setRuns(res.data?.runs || []);
      })
      .catch((e) => {
        if (!cancelled) {
          setRuns([]);
          setError(apiErrorMessage(e, 'Failed to load sync history.'));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [connector]);

  return (
    <Dialog open={!!connector} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Sync history — {connector?.name}</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {loading && <LinearProgress sx={{ mb: 2 }} />}
        {!loading && !error && runs.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            No sync runs recorded for this connector yet.
          </Typography>
        )}
        {runs.length > 0 && (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Started</TableCell>
                  <TableCell>Resource type</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Items</TableCell>
                  <TableCell align="right">Attempts</TableCell>
                  <TableCell>HTTP</TableCell>
                  <TableCell>Payload hash</TableCell>
                  <TableCell>Error</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {runs.map((run) => (
                  <TableRow key={run.id} hover>
                    <TableCell>{formatDate(run.started_at)}</TableCell>
                    <TableCell><Typography variant="body2" fontFamily="monospace">{run.resource_type}</Typography></TableCell>
                    <TableCell>{statusChip(run.status)}</TableCell>
                    <TableCell align="right">{run.resource_count}</TableCell>
                    <TableCell align="right">{run.attempts}</TableCell>
                    <TableCell>{run.http_status || '—'}</TableCell>
                    <TableCell>
                      <Tooltip title={run.payload_hash || ''}>
                        <Typography variant="caption" fontFamily="monospace">{run.payload_hash ? run.payload_hash.slice(0, 12) : '—'}</Typography>
                      </Tooltip>
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" color={run.error ? 'error.main' : 'text.secondary'}>
                        {run.error ? truncateMiddle(run.error, 80) : '—'}
                      </Typography>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
};

/* ------------------------------------------------------------------ */
/* Provider catalog                                                    */
/* ------------------------------------------------------------------ */

const ProviderCatalog: React.FC<{
  providers: CatalogProvider[];
  canManage: boolean;
  onConfigure: (providerId: string) => void;
  onRefresh: () => void;
}> = ({ providers, canManage, onConfigure, onRefresh }) => {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return providers.filter((p) => {
      if (status !== 'all' && p.status !== status) return false;
      if (!q) return true;
      return [p.name, p.vendor, p.category, p.summary, p.id].some((v) => (v || '').toLowerCase().includes(q));
    });
  }, [providers, query, status]);

  const implementedCount = providers.filter((p) => p.status === 'implemented').length;
  const plannedCount = providers.filter((p) => p.status === 'planned').length;
  const legacyCount = providers.filter((p) => p.status === 'legacy').length;

  return (
    <Box>
      <Alert severity="info" sx={{ mb: 2 }}>
        <AlertTitle sx={{ mb: 0.5 }}>Honest connector catalog</AlertTitle>
        {implementedCount} provider(s) are available in this build, {legacyCount} are handled by existing routes outside this hub, and {plannedCount} are planned with no adapter shipped.
        Planned providers cannot be configured here until a verified adapter exists.
      </Alert>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
        <TextField
          size="small"
          label="Search providers"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          sx={{ flex: 1 }}
        />
        <FormControl size="small" sx={{ minWidth: 180 }}>
          <InputLabel>Status</InputLabel>
          <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <MenuItem value="all">All statuses</MenuItem>
            <MenuItem value="implemented">Available</MenuItem>
            <MenuItem value="legacy">Legacy route</MenuItem>
            <MenuItem value="planned">Planned</MenuItem>
          </Select>
        </FormControl>
        <Button variant="outlined" startIcon={<Refresh />} onClick={onRefresh}>Reload catalog</Button>
      </Stack>
      {filtered.length === 0 ? (
        <Card variant="outlined">
          <CardContent>
            <Typography variant="body2" color="text.secondary">No providers match this filter.</Typography>
          </CardContent>
        </Card>
      ) : (
        <Grid container spacing={2}>
          {filtered.map((p) => (
            <Grid item xs={12} md={6} xl={4} key={p.id}>
              <Card variant="outlined" sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                <CardContent sx={{ flex: 1 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="h6" fontWeight={600}>{p.name}</Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'capitalize' }}>
                        {p.vendor} · {p.category.replace(/_/g, ' ')}
                      </Typography>
                    </Box>
                    {statusChip(p.status)}
                  </Stack>
                  <Typography variant="body2" sx={{ mt: 1.5, mb: 1.5 }}>{p.summary}</Typography>
                  <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap" sx={{ mb: 1 }}>
                    {p.data.map((d) => (
                      <Chip key={d} label={d.replace(/_/g, ' ')} size="small" variant="outlined" />
                    ))}
                  </Stack>
                  <Typography variant="caption" color="text.secondary" display="block">
                    Auth: <strong>{p.auth.replace(/_/g, ' ')}</strong>
                  </Typography>
                  <Typography variant="caption" color="text.secondary" display="block">
                    Requires: {p.requires.join(', ')}
                  </Typography>
                  {(p.notes || []).length > 0 && (
                    <Box component="ul" sx={{ pl: 2, mt: 1, mb: 0 }}>
                      {(p.notes || []).map((note) => (
                        <Typography component="li" variant="caption" color="text.secondary" key={note}>{note}</Typography>
                      ))}
                    </Box>
                  )}
                </CardContent>
                <Divider />
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 2, py: 1.25 }}>
                  <Link href={safeHttpsUrl(p.docs_url)} target="_blank" rel="noopener noreferrer" variant="caption" underline="hover">
                    Vendor documentation
                  </Link>
                  {p.status === 'implemented' ? (
                    canManage ? (
                      <Button size="small" variant="contained" startIcon={<Add />} onClick={() => onConfigure(p.id)}>
                        Configure
                      </Button>
                    ) : (
                      <Tooltip title="Admin role required to create connectors">
                        <span><Button size="small" variant="outlined" disabled>Configure</Button></span>
                      </Tooltip>
                    )
                  ) : (
                    <Chip size="small" label={p.configured > 0 ? `${p.configured} configured` : 'Not available'} variant="outlined" />
                  )}
                </Stack>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}
    </Box>
  );
};

/* ------------------------------------------------------------------ */
/* Main page                                                           */
/* ------------------------------------------------------------------ */

const Integrations: React.FC = () => {
  const { user } = useAuth();
  const canManage = isAdminRole(user?.role);
  const canOperate = roleAtLeast(user?.role, 'operator');

  const [connectors, setConnectors] = useState<Connector[]>([]);
  const [providers, setProviders] = useState<CatalogProvider[]>([]);
  const [summary, setSummary] = useState<IntegrationSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [tab, setTab] = useState(0);
  const [busy, setBusy] = useState<{ id: string; action: string } | null>(null);

  const [formDialog, setFormDialog] = useState<{ mode: 'create' | 'edit'; providerId: string; connector?: Connector } | null>(null);
  const [oauthFor, setOauthFor] = useState<Connector | null>(null);
  const [historyFor, setHistoryFor] = useState<Connector | null>(null);
  const [reportFor, setReportFor] = useState<Connector | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Connector | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [catalogRes, connectorsRes, summaryRes] = await Promise.all([
        integrationService.catalog(),
        integrationService.connectors(),
        integrationService.summary(),
      ]);
      setProviders(catalogRes.data?.providers || []);
      setConnectors(connectorsRes.data?.connectors || []);
      setSummary(summaryRes.data || null);
      setLoadError(null);
    } catch (e) {
      if (!silent) {
        setConnectors([]);
        setProviders([]);
        setSummary(null);
      }
      setLoadError(apiErrorMessage(e, 'Unable to load integrations from the server.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const providerName = (id: string): string => {
    const p = providers.find((x) => x.id === id);
    return p?.name || id;
  };

  const handleTest = async (connector: Connector) => {
    setBusy({ id: connector.id, action: 'test' });
    try {
      const res = await integrationService.testConnector(connector.id);
      setNotice({ severity: 'success', message: res.data?.message || `${connector.name}: credentials verified.` });
    } catch (e) {
      setNotice({ severity: 'error', message: apiErrorMessage(e, `${connector.name}: credential test failed.`) });
    } finally {
      setBusy(null);
      await loadAll(true);
    }
  };

  const handleSync = async (connector: Connector, force = false) => {
    setBusy({ id: connector.id, action: 'sync' });
    try {
      const res = await integrationService.syncConnector(connector.id, { force });
      const data = res.data || {};
      const runs: SyncRun[] = data.runs || [];
      const status: string = data.status || 'unknown';
      if (data.report) {
        const s = data.report.summary;
        setNotice({
          severity: status === 'partial' ? 'warning' : 'success',
          message: `${connector.name}: ${s.findings} finding(s) across ${s.assets} resource(s) in AWS account ${data.report.account}.${
            status === 'partial' ? ` ${s.checks_failed} check(s) could not be read, so this is not the full picture.` : ''}`,
        });
        setReportFor(connector);
      } else if (status === 'success') {
        setNotice({
          severity: 'success',
          message: `${connector.name}: sync ${status} — ${data.count ?? 0} item(s) across ${runs.length} run(s).`,
        });
      } else if (status === 'skipped') {
        const reasons = (data.skipped || []).map((s: any) => `${s.resource_type}: ${s.reason}`).join('; ');
        setNotice({
          severity: 'warning',
          message: `${connector.name}: nothing was sent.${reasons ? ` ${reasons}.` : ''}`,
        });
      } else {
        const failed = runs.find((r) => r.status === 'failed');
        setNotice({
          severity: 'error',
          message: `${connector.name}: sync ${status}. ${failed?.error || (data.notes || []).join(' ')}`.trim(),
        });
      }
    } catch (e) {
      setNotice({ severity: 'error', message: apiErrorMessage(e, `${connector.name}: sync failed.`) });
    } finally {
      setBusy(null);
      await loadAll(true);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await integrationService.deleteConnector(deleteTarget.id);
      setNotice({ severity: 'success', message: `Connector "${deleteTarget.name}" deleted.` });
      setDeleteTarget(null);
      await loadAll(true);
    } catch (e) {
      setNotice({ severity: 'error', message: apiErrorMessage(e, 'Failed to delete connector.') });
    } finally {
      setDeleting(false);
    }
  };

  const onSaved = (n: Notice) => {
    setNotice(n);
    loadAll(true);
  };

  const openCreate = (providerId = 'vanta') => {
    setFormDialog({ mode: 'create', providerId });
  };

  const keyConfigured = summary?.credential_key_configured !== false;

  return (
    <PageFrame
      eyebrow="Connector hub"
      title="Integrations"
      subtitle="Connectors for AWS, Vanta, IBM Key Protect and IBM QRadar. Credentials are sealed at rest and never returned by the API; synchronization reports exactly what was sent, skipped or refused."
      action={
        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
          <Button variant="outlined" size="small" startIcon={<Refresh />} onClick={() => loadAll()} disabled={loading}>
            Refresh
          </Button>
          <Button variant="outlined" size="small" startIcon={<Extension />} onClick={() => setTab(1)}>
            Provider catalog
          </Button>
          <Tooltip title={canManage ? '' : 'Admin role required to add connectors'}>
            <span>
              <Button
                variant="contained"
                size="small"
                startIcon={<Add />}
                onClick={() => openCreate('vanta')}
                disabled={!canManage || loading || !!loadError}
              >
                Add connector
              </Button>
            </span>
          </Tooltip>
        </Stack>
      }
    >
      <Stack spacing={2}>
        {notice && (
          <Alert severity={notice.severity} onClose={() => setNotice(null)}>{notice.message}</Alert>
        )}
        {loadError && (
          <Alert
            severity="error"
            action={<Button color="inherit" size="small" onClick={() => loadAll()}>Retry</Button>}
          >
            {loadError}
          </Alert>
        )}
        {!loading && !loadError && !keyConfigured && (
          <Alert severity="warning">
            <AlertTitle>Credential encryption key is not configured</AlertTitle>
            Connector creation and credential decryption require <code>RIVICQ_INTEGRATION_ENCRYPTION_KEY</code> (a 32-byte key) on the API server.
            Existing connectors cannot be tested or synchronized until the key is restored.
          </Alert>
        )}
        {loading && <LinearProgress />}

        <Grid container spacing={2}>
          <Grid item xs={12} sm={6} md={3}>
            <SummaryCard
              label="Configured connectors"
              value={summary ? summary.connectors_total : '—'}
              helper={summary ? `${summary.connectors_active} active` : undefined}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <SummaryCard
              label="Available providers"
              value={summary ? `${summary.providers_implemented}/${summary.providers_available}` : '—'}
              helper="Implemented adapters / catalog entries"
            />
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <SummaryCard
              label="Sync runs"
              value={summary ? summary.sync_runs_total : '—'}
              helper={summary?.last_sync_completed_at ? `Last: ${formatDate(summary.last_sync_completed_at)}` : 'No syncs recorded'}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <SummaryCard
              label="Workspace role"
              value={(user?.role || 'viewer').toUpperCase()}
              helper={canManage ? 'You can create, edit and delete connectors' : canOperate ? 'You can test and sync connectors' : 'Read-only access'}
            />
          </Grid>
        </Grid>

        <Card variant="outlined">
          <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }}>
            <Tab label={`Connectors${summary ? ` (${summary.connectors_total})` : ''}`} />
            <Tab label={`Provider catalog${summary ? ` (${summary.providers_available})` : ''}`} />
          </Tabs>

          <CardContent>
            {tab === 0 && (
              <>
                {loading && connectors.length === 0 ? (
                  <Box display="flex" justifyContent="center" py={6}><CircularProgress size={28} /></Box>
                ) : connectors.length === 0 ? (
                  <Box textAlign="center" py={6}>
                    <Extension sx={{ fontSize: 44, color: 'text.disabled', mb: 1 }} />
                    <Typography variant="h6" gutterBottom>No connectors configured for this tenant</Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 560, mx: 'auto', mb: 2 }}>
                      Available today: read-only AWS account scans, Vanta Build Integrations, IBM Key Protect metadata and IBM QRadar offenses.
                      Other vendors in the catalog are explicitly marked as planned or handled by legacy routes.
                    </Typography>
                    <Stack direction="row" spacing={1} justifyContent="center">
                      <Button variant="outlined" onClick={() => setTab(1)}>View provider catalog</Button>
                      <Button variant="contained" startIcon={<Add />} disabled={!canManage} onClick={() => openCreate('vanta')}>
                        Add connector
                      </Button>
                    </Stack>
                  </Box>
                ) : (
                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>Connector</TableCell>
                          <TableCell>Configuration</TableCell>
                          <TableCell>Status</TableCell>
                          <TableCell>Last test</TableCell>
                          <TableCell>Last sync</TableCell>
                          <TableCell align="right">Actions</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {connectors.map((c) => {
                          const isBusy = busy?.id === c.id;
                          const resourceCount = Object.keys(c.config?.resource_ids || {}).length;
                          const isPublicVanta = c.provider === 'vanta' && c.environment === 'public';
                          return (
                            <TableRow key={c.id} hover>
                              <TableCell sx={{ minWidth: 220 }}>
                                <Typography variant="subtitle2" fontWeight={600}>{c.name}</Typography>
                                <Typography variant="caption" color="text.secondary" display="block">
                                  {c.provider_name || providerName(c.provider)} · {c.environment}
                                </Typography>
                                <Typography variant="caption" color="text.secondary" display="block">
                                  Credential: {c.credential_set ? (c.credential_hint || 'stored') : 'not stored'}
                                </Typography>
                              </TableCell>
                              <TableCell sx={{ minWidth: 220 }}>
                                <Typography variant="caption" fontFamily="monospace" display="block">
                                  {truncateMiddle(c.base_url, 48)}
                                </Typography>
                                {c.provider === 'vanta' && (
                                  <Typography variant="caption" color="text.secondary" display="block">
                                    {resourceCount} resource type(s) mapped · owner: {c.config?.owner || 'not set'}
                                  </Typography>
                                )}
                                {c.provider === 'ibm_key_protect' && (
                                  <Typography variant="caption" color="text.secondary" display="block">
                                    instance: {c.config?.instance_id || '—'} · region: {c.config?.region || 'custom'}
                                  </Typography>
                                )}
                                {c.provider === 'aws' && (
                                  <Typography variant="caption" color="text.secondary" display="block">
                                    {c.config?.role_arn || 'Access key'} · regions: {(c.config?.regions || []).join(', ') || 'all enabled'}
                                  </Typography>
                                )}
                                {c.provider === 'ibm_qradar' && (
                                  <Typography variant="caption" color="text.secondary" display="block">
                                    API version: {c.config?.api_version || '19.0'}
                                  </Typography>
                                )}
                              </TableCell>
                              <TableCell sx={{ minWidth: 150 }}>
                                <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">
                                  {statusChip(c.status)}
                                  {isPublicVanta && (
                                    <Chip
                                      size="small"
                                      icon={c.oauth_authorized ? <CheckCircle /> : <Warning />}
                                      label={c.oauth_authorized ? 'OAuth authorized' : 'OAuth required'}
                                      color={c.oauth_authorized ? 'success' : 'warning'}
                                      variant="outlined"
                                    />
                                  )}
                                </Stack>
                              </TableCell>
                              <TableCell sx={{ minWidth: 170 }}>
                                {c.last_test_status ? (
                                  <>
                                    <Box>{statusChip(c.last_test_status)}</Box>
                                    <Typography variant="caption" color="text.secondary" display="block">{formatDate(c.last_test_at)}</Typography>
                                    {c.last_test_message && (
                                      <Tooltip title={c.last_test_message}>
                                        <Typography variant="caption" color="text.secondary" display="block" noWrap sx={{ maxWidth: 200 }}>
                                          {c.last_test_message}
                                        </Typography>
                                      </Tooltip>
                                    )}
                                  </>
                                ) : (
                                  <Typography variant="caption" color="text.secondary">Not tested</Typography>
                                )}
                              </TableCell>
                              <TableCell sx={{ minWidth: 170 }}>
                                {c.last_sync_status ? (
                                  <>
                                    <Box>{statusChip(c.last_sync_status)}</Box>
                                    <Typography variant="caption" color="text.secondary" display="block">{formatDate(c.last_sync_at)}</Typography>
                                    {c.last_sync_error && (
                                      <Tooltip title={c.last_sync_error}>
                                        <Typography variant="caption" color="error.main" display="block" noWrap sx={{ maxWidth: 200 }}>
                                          {c.last_sync_error}
                                        </Typography>
                                      </Tooltip>
                                    )}
                                  </>
                                ) : (
                                  <Typography variant="caption" color="text.secondary">Never synced</Typography>
                                )}
                              </TableCell>
                              <TableCell align="right" sx={{ minWidth: 250 }}>
                                <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap" justifyContent="flex-end">
                                  <Tooltip title={canOperate ? 'Verify credentials against the provider API' : 'Operator role required'}>
                                    <span>
                                      <Button
                                        size="small"
                                        variant="outlined"
                                        startIcon={isBusy && busy?.action === 'test' ? <CircularProgress size={12} /> : <Science />}
                                        disabled={!canOperate || isBusy || c.status === 'disabled'}
                                        onClick={() => handleTest(c)}
                                      >
                                        Test
                                      </Button>
                                    </span>
                                  </Tooltip>
                                  <Tooltip title={!canOperate ? 'Operator role required' : c.provider === 'aws' ? 'Scan the account now; this can take up to two minutes' : 'Push findings (Vanta) or collect metadata (IBM)'}>
                                    <span>
                                      <Button
                                        size="small"
                                        variant="contained"
                                        startIcon={isBusy && busy?.action === 'sync' ? <CircularProgress size={12} color="inherit" /> : <Sync />}
                                        disabled={!canOperate || isBusy || c.status === 'disabled'}
                                        onClick={() => handleSync(c)}
                                      >
                                        {c.provider === 'aws' ? 'Scan' : 'Sync'}
                                      </Button>
                                    </span>
                                  </Tooltip>
                                  {c.provider === 'aws' && (
                                    <Button size="small" variant="outlined" onClick={() => setReportFor(c)}>Report</Button>
                                  )}
                                  {isPublicVanta && (
                                    <Tooltip title={canManage ? 'Exchange a Vanta authorization code' : 'Admin role required'}>
                                      <span>
                                        <Button
                                          size="small"
                                          variant="outlined"
                                          startIcon={<Key />}
                                          disabled={!canManage || isBusy}
                                          onClick={() => setOauthFor(c)}
                                        >
                                          Authorize
                                        </Button>
                                      </span>
                                    </Tooltip>
                                  )}
                                  <Tooltip title="View sync history">
                                    <span>
                                      <Button size="small" startIcon={<History />} onClick={() => setHistoryFor(c)}>History</Button>
                                    </span>
                                  </Tooltip>
                                  <Tooltip title={canManage ? 'Edit connector' : 'Admin role required'}>
                                    <span>
                                      <Button
                                        size="small"
                                        startIcon={<Edit />}
                                        disabled={!canManage || isBusy}
                                        onClick={() => setFormDialog({ mode: 'edit', providerId: c.provider, connector: c })}
                                      >
                                        Edit
                                      </Button>
                                    </span>
                                  </Tooltip>
                                  <Tooltip title={canManage ? 'Delete connector' : 'Admin role required'}>
                                    <span>
                                      <Button
                                        size="small"
                                        color="error"
                                        startIcon={<Delete />}
                                        disabled={!canManage || isBusy}
                                        onClick={() => setDeleteTarget(c)}
                                      >
                                        Delete
                                      </Button>
                                    </span>
                                  </Tooltip>
                                </Stack>
                                <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
                                  {c.provider === 'vanta' && c.status !== 'disabled'
                                    ? 'Sync sends the current findings as a state-of-world snapshot per mapped resource type.'
                                    : c.provider !== 'vanta'
                                      ? (c.provider === 'aws'
                                        ? 'Read-only scan; nothing is changed in AWS.'
                                        : 'Sync collects provider metadata only; nothing is written to the provider.')
                                      : ''}
                                </Typography>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}
                <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 2 }}>
                  Planned providers in the catalog have no adapter in this build. Legacy routes (GitHub Enterprise, AWS, Azure, GCP, Zoho CRM) are managed from their existing pages and are not duplicated here.
                </Typography>
              </>
            )}

            {tab === 1 && (
              <ProviderCatalog
                providers={providers}
                canManage={canManage}
                onConfigure={(providerId) => openCreate(providerId)}
                onRefresh={() => loadAll()}
              />
            )}
          </CardContent>
        </Card>
      </Stack>

      {formDialog && (
        <ConnectorDialog
          open={!!formDialog}
          mode={formDialog.mode}
          providerId={formDialog.providerId}
          connector={formDialog.connector}
          providers={providers}
          onClose={() => setFormDialog(null)}
          onSaved={onSaved}
        />
      )}

      <OAuthDialog connector={oauthFor} onClose={() => setOauthFor(null)} onDone={onSaved} />
      <PostureReportDialog connector={reportFor} onClose={() => setReportFor(null)} />
      <RunHistoryDialog connector={historyFor} onClose={() => setHistoryFor(null)} />

      <Dialog open={!!deleteTarget} onClose={deleting ? undefined : () => setDeleteTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Delete connector?</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2">
            Delete <strong>{deleteTarget?.name}</strong>? Its encrypted credentials and sync history are removed.
            {deleteTarget?.provider === 'vanta' ? ' RivicQ will also attempt to suspend the stored Vanta token.' : ''}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)} disabled={deleting}>Cancel</Button>
          <Button color="error" variant="contained" onClick={handleDelete} disabled={deleting}>
            {deleting ? 'Deleting…' : 'Delete connector'}
          </Button>
        </DialogActions>
      </Dialog>
    </PageFrame>
  );
};

export default Integrations;
