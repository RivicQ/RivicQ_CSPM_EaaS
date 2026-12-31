import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  Grid,
  InputLabel,
  LinearProgress,
  MenuItem,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { Add, Cloud, Delete, Refresh, Sync } from '@mui/icons-material';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import PageFrame from '../../components/PageFrame';
import { cloudService } from '../../services/api';

const CLOUD_COLORS: Record<string, string> = {
  aws: '#FF9900',
  gcp: '#4285F4',
  ibm_cloud: '#052FAD',
  azure: '#0078D4',
};

const providerLabel = (provider: string): string => {
  const labels: Record<string, string> = {
    aws: 'AWS',
    gcp: 'Google Cloud',
    ibm_cloud: 'IBM Cloud',
    azure: 'Azure',
  };
  return labels[provider] || provider;
};

const apiErrorMessage = (error: unknown, fallback: string): string => {
  const e = error as any;
  return e?.response?.data?.message || e?.response?.data?.error || e?.message || fallback;
};

const formatDate = (value?: string | null): string => {
  if (!value) return 'Never';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? 'Unknown' : d.toLocaleString();
};

const MultiCloud: React.FC = () => {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ severity: 'success' | 'error'; message: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newAccount, setNewAccount] = useState({
    provider: 'aws',
    account_id: '',
    account_name: '',
    regions: '',
  });

  const loadCloudData = useCallback(async () => {
    setLoading(true);
    try {
      const [accountsRes, summaryRes] = await Promise.all([
        cloudService.getCloudAccounts(),
        cloudService.getResourcesSummary(),
      ]);
      setAccounts(accountsRes.data?.accounts || []);
      setSummary(summaryRes.data || null);
      setError(null);
    } catch (e) {
      setAccounts([]);
      setSummary(null);
      setError(apiErrorMessage(e, 'Unable to load cloud accounts from the server.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCloudData();
  }, [loadCloudData]);

  const handleCreateAccount = async () => {
    setCreateError(null);
    if (!newAccount.account_id.trim()) {
      setCreateError('Account ID is required.');
      return;
    }
    setCreating(true);
    try {
      await cloudService.addCloudAccount({
        provider: newAccount.provider,
        account_id: newAccount.account_id.trim(),
        account_name: newAccount.account_name.trim() || newAccount.account_id.trim(),
        regions: newAccount.regions.split(',').map((r) => r.trim()).filter(Boolean),
      });
      setCreateDialogOpen(false);
      setNewAccount({ provider: 'aws', account_id: '', account_name: '', regions: '' });
      setNotice({ severity: 'success', message: 'Cloud account registered for this tenant.' });
      await loadCloudData();
    } catch (e) {
      setCreateError(apiErrorMessage(e, 'Failed to register cloud account.'));
    } finally {
      setCreating(false);
    }
  };

  const handleSync = async (account: any) => {
    setBusyId(account.id);
    try {
      await cloudService.syncCloudAccount(account.id);
      setNotice({ severity: 'success', message: `${account.account_name || account.account_id}: sync requested.` });
    } catch (e) {
      setNotice({ severity: 'error', message: apiErrorMessage(e, 'Cloud account sync failed.') });
    } finally {
      setBusyId(null);
      await loadCloudData();
    }
  };

  const handleDelete = async (account: any) => {
    if (!window.confirm(`Remove cloud account "${account.account_name || account.account_id}" from this tenant?`)) return;
    setBusyId(account.id);
    try {
      await cloudService.deleteCloudAccount(account.id);
      setNotice({ severity: 'success', message: 'Cloud account removed.' });
      await loadCloudData();
    } catch (e) {
      setNotice({ severity: 'error', message: apiErrorMessage(e, 'Failed to remove cloud account.') });
    } finally {
      setBusyId(null);
    }
  };

  const byProvider: Record<string, number> = summary?.by_provider || {};
  const barData = Object.entries(byProvider).map(([name, value]) => ({
    name: providerLabel(name),
    resources: Number(value) || 0,
    color: CLOUD_COLORS[name] || '#7c3aed',
  }));
  const byService: Record<string, number> = summary?.by_service || {};
  const serviceEntries = Object.entries(byService);
  const findings = summary?.security_findings || {};
  const compliance = summary?.compliance || {};
  const complianceEntries = Object.entries(compliance);
  const totalResources = summary?.total_resources ?? 0;

  return (
    <PageFrame
      eyebrow="Enterprise · Cloud accounts"
      title="Multi-Cloud"
      subtitle="Cloud accounts registered for this tenant. Inventory totals and findings are shown only when the backend has measured them; nothing is synthesized when data is missing."
      action={
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" size="small" startIcon={<Refresh />} onClick={loadCloudData} disabled={loading}>
            Refresh
          </Button>
          <Button variant="contained" size="small" startIcon={<Add />} onClick={() => setCreateDialogOpen(true)}>
            Add cloud account
          </Button>
        </Stack>
      }
    >
      <Stack spacing={2}>
        {loading && <LinearProgress />}
        {error && (
          <Alert severity="error" action={<Button color="inherit" size="small" onClick={loadCloudData}>Retry</Button>}>
            {error}
          </Alert>
        )}
        {notice && <Alert severity={notice.severity} onClose={() => setNotice(null)}>{notice.message}</Alert>}

        <Grid container spacing={2}>
          <Grid item xs={12} sm={6} md={3}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="overline" color="text.secondary">Cloud accounts</Typography>
                <Typography variant="h4" fontWeight={700}>{summary?.total_accounts ?? accounts.length}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="overline" color="text.secondary">Inventoried resources</Typography>
                <Typography variant="h4" fontWeight={700}>{totalResources}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="overline" color="text.secondary">Critical findings</Typography>
                <Typography variant="h4" fontWeight={700} color="error.main">{Number(findings.critical) || 0}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="overline" color="text.secondary">High findings</Typography>
                <Typography variant="h4" fontWeight={700} color="warning.main">{Number(findings.high) || 0}</Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        {summary?.message && (
          <Alert severity="info">{summary.message}</Alert>
        )}

        <Card variant="outlined">
          <CardContent>
            <Typography variant="h6" gutterBottom>Registered cloud accounts</Typography>
            {accounts.length === 0 ? (
              <Box py={3} textAlign="center">
                <Cloud sx={{ fontSize: 40, color: 'text.disabled', mb: 1 }} />
                <Typography variant="body2" color="text.secondary">
                  No cloud accounts are registered for this tenant yet. Add an account or connect cloud credentials from the cloud connector pages.
                </Typography>
              </Box>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Account</TableCell>
                      <TableCell>Provider</TableCell>
                      <TableCell>Account ID</TableCell>
                      <TableCell>Regions</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Last scan</TableCell>
                      <TableCell align="right">Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {accounts.map((acct) => (
                      <TableRow key={acct.id} hover>
                        <TableCell>{acct.account_name || acct.account_id}</TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            label={providerLabel(acct.provider)}
                            sx={{
                              bgcolor: `${CLOUD_COLORS[acct.provider] || '#7c3aed'}22`,
                              color: CLOUD_COLORS[acct.provider] || '#7c3aed',
                              fontWeight: 600,
                            }}
                          />
                        </TableCell>
                        <TableCell><Typography variant="body2" fontFamily="monospace">{acct.account_id}</Typography></TableCell>
                        <TableCell>{(acct.regions || []).join(', ') || '—'}</TableCell>
                        <TableCell>{acct.status || 'unknown'}</TableCell>
                        <TableCell>{formatDate(acct.last_scan_at)}</TableCell>
                        <TableCell align="right">
                          <Button
                            size="small"
                            startIcon={<Sync />}
                            disabled={busyId === acct.id}
                            onClick={() => handleSync(acct)}
                          >
                            Sync
                          </Button>
                          <Button
                            size="small"
                            color="error"
                            startIcon={<Delete />}
                            disabled={busyId === acct.id}
                            onClick={() => handleDelete(acct)}
                          >
                            Remove
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>

        <Grid container spacing={2}>
          <Grid item xs={12} md={6}>
            <Card variant="outlined" sx={{ height: '100%' }}>
              <CardContent>
                <Typography variant="h6" gutterBottom>Resources by cloud provider</Typography>
                {barData.length === 0 ? (
                  <Typography variant="body2" color="text.secondary" sx={{ py: 4 }}>
                    No per-provider resource counts have been reported yet. Run an inventory scan to populate this chart.
                  </Typography>
                ) : (
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={barData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="resources">
                        {barData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} md={6}>
            <Card variant="outlined" sx={{ height: '100%' }}>
              <CardContent>
                <Typography variant="h6" gutterBottom>Resources by service</Typography>
                {serviceEntries.length === 0 ? (
                  <Typography variant="body2" color="text.secondary" sx={{ py: 4 }}>
                    No service-level resource counts have been reported yet.
                  </Typography>
                ) : (
                  <Stack spacing={1} sx={{ mt: 1 }}>
                    {serviceEntries.map(([service, count]) => (
                      <Box key={service} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Typography variant="body2">{service}</Typography>
                        <Chip size="small" label={Number(count) || 0} variant="outlined" />
                      </Box>
                    ))}
                  </Stack>
                )}
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        {complianceEntries.length > 0 && (
          <Card variant="outlined">
            <CardContent>
              <Typography variant="h6" gutterBottom>Compliance coverage</Typography>
              <Grid container spacing={2}>
                {complianceEntries.map(([framework, score]) => (
                  <Grid item xs={12} sm={4} key={framework}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Typography variant="subtitle2">{framework.toUpperCase()}</Typography>
                      <Chip size="small" label={String(score)} />
                    </Box>
                  </Grid>
                ))}
              </Grid>
            </CardContent>
          </Card>
        )}
      </Stack>

      <Dialog open={createDialogOpen} onClose={creating ? undefined : () => setCreateDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Add cloud account</DialogTitle>
        <DialogContent dividers>
          {createError && <Alert severity="error" sx={{ mb: 2 }}>{createError}</Alert>}
          <Stack spacing={2} sx={{ pt: 0.5 }}>
            <FormControl fullWidth size="small">
              <InputLabel>Cloud provider</InputLabel>
              <Select
                value={newAccount.provider}
                label="Cloud provider"
                onChange={(e) => setNewAccount({ ...newAccount, provider: e.target.value })}
              >
                <MenuItem value="aws">AWS</MenuItem>
                <MenuItem value="gcp">Google Cloud</MenuItem>
                <MenuItem value="ibm_cloud">IBM Cloud</MenuItem>
                <MenuItem value="azure">Azure</MenuItem>
              </Select>
            </FormControl>
            <TextField
              label="Account ID"
              value={newAccount.account_id}
              onChange={(e) => setNewAccount({ ...newAccount, account_id: e.target.value })}
              fullWidth
              size="small"
              required
            />
            <TextField
              label="Account name"
              value={newAccount.account_name}
              onChange={(e) => setNewAccount({ ...newAccount, account_name: e.target.value })}
              fullWidth
              size="small"
            />
            <TextField
              label="Regions"
              value={newAccount.regions}
              onChange={(e) => setNewAccount({ ...newAccount, regions: e.target.value })}
              helperText="Optional, comma separated (for example us-east-1, eu-west-1)."
              fullWidth
              size="small"
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateDialogOpen(false)} disabled={creating}>Cancel</Button>
          <Button onClick={handleCreateAccount} variant="contained" disabled={creating}>
            {creating ? 'Adding…' : 'Add account'}
          </Button>
        </DialogActions>
      </Dialog>
    </PageFrame>
  );
};

export default MultiCloud;
