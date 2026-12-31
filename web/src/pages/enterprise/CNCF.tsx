import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Grid,
  IconButton,
  LinearProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import { CheckCircle, Refresh, Sync, Warning } from '@mui/icons-material';
import PageFrame from '../../components/PageFrame';
import { cncfService } from '../../services/api';

type ToolStatus = 'healthy' | 'unhealthy' | 'pending' | 'unknown';

const normalizeToolStatus = (status?: string): ToolStatus => {
  const s = (status || '').toLowerCase();
  if (['healthy', 'active', 'ok', 'up', 'connected', 'running'].includes(s)) return 'healthy';
  if (['unhealthy', 'error', 'failed', 'down', 'degraded'].includes(s)) return 'unhealthy';
  if (['pending', 'checking', 'unknown', ''].includes(s)) return 'pending';
  return 'unknown';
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

const ToolStatusChip: React.FC<{ status: ToolStatus }> = ({ status }) => {
  if (status === 'healthy') return <Chip size="small" color="success" icon={<CheckCircle />} label="Healthy" />;
  if (status === 'unhealthy') return <Chip size="small" color="error" icon={<Warning />} label="Unhealthy" />;
  if (status === 'pending') return <Chip size="small" variant="outlined" label="Pending" />;
  return <Chip size="small" variant="outlined" color="warning" label="Unknown" />;
};

const ObservabilityChip: React.FC<{ value?: string }> = ({ value }) => {
  const v = (value || 'unconfigured').toLowerCase();
  if (['enabled', 'configured', 'ok', 'active'].includes(v)) {
    return <Chip size="small" color="success" icon={<CheckCircle />} label={v} />;
  }
  if (['disabled', 'error', 'failed'].includes(v)) {
    return <Chip size="small" color="error" icon={<Warning />} label={v} />;
  }
  return <Chip size="small" variant="outlined" label={v} />;
};

const CNCF: React.FC = () => {
  const [tools, setTools] = useState<any[]>([]);
  const [dashboard, setDashboard] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ severity: 'success' | 'error'; message: string } | null>(null);
  const [checkingId, setCheckingId] = useState<string | null>(null);

  const loadCNCFData = useCallback(async () => {
    setLoading(true);
    try {
      const [toolsRes, dashboardRes] = await Promise.all([
        cncfService.getTools(),
        cncfService.getCNCFDashboard(),
      ]);
      setTools(toolsRes.data?.tools || []);
      setDashboard(dashboardRes.data || null);
      setError(null);
    } catch (e) {
      setTools([]);
      setDashboard(null);
      setError(apiErrorMessage(e, 'Unable to load CNCF tool data from the server.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCNCFData();
  }, [loadCNCFData]);

  const handleHealthCheck = async (tool: any) => {
    setCheckingId(tool.id);
    try {
      await cncfService.checkToolHealth(tool.id);
      setNotice({ severity: 'success', message: `${tool.tool_name}: health check requested.` });
      await loadCNCFData();
    } catch (e) {
      setNotice({ severity: 'error', message: apiErrorMessage(e, `${tool.tool_name}: health check failed.`) });
    } finally {
      setCheckingId(null);
    }
  };

  const summary = dashboard?.tools_summary || {};
  const totalTools = summary.total ?? tools.length;
  const healthy = summary.healthy ?? 0;
  const unhealthy = summary.unhealthy ?? 0;
  const pending = summary.pending ?? 0;

  // Category cards are derived from the tools the tenant actually registered;
  // the API's by_category map is used when present.
  const categories: Record<string, string[]> = {};
  Object.entries(dashboard?.by_category || {}).forEach(([category, names]) => {
    categories[category] = Array.isArray(names) ? (names as string[]) : [];
  });
  if (Object.keys(categories).length === 0) {
    tools.forEach((tool) => {
      const key = tool.tool_type || 'other';
      if (!categories[key]) categories[key] = [];
      categories[key].push(tool.tool_name);
    });
  }
  const categoryEntries = Object.entries(categories);
  const observability = dashboard?.observability || {};

  return (
    <PageFrame
      eyebrow="Enterprise · CNCF tools"
      title="CNCF Tools Integration"
      subtitle="Tools registered for this tenant and their latest recorded health. Nothing is listed as healthy until a health check has actually succeeded."
      action={
        <Button variant="outlined" size="small" startIcon={<Refresh />} onClick={loadCNCFData} disabled={loading}>
          Refresh
        </Button>
      }
    >
      <Stack spacing={2}>
        {loading && <LinearProgress />}
        {error && (
          <Alert severity="error" action={<Button color="inherit" size="small" onClick={loadCNCFData}>Retry</Button>}>
            {error}
          </Alert>
        )}
        {notice && <Alert severity={notice.severity} onClose={() => setNotice(null)}>{notice.message}</Alert>}

        <Grid container spacing={2}>
          <Grid item xs={12} sm={6} md={3}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="overline" color="text.secondary">Registered tools</Typography>
                <Typography variant="h4" fontWeight={700}>{totalTools}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="overline" color="text.secondary">Healthy</Typography>
                <Typography variant="h4" fontWeight={700} color="success.main">{healthy}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="overline" color="text.secondary">Unhealthy</Typography>
                <Typography variant="h4" fontWeight={700} color="error.main">{unhealthy}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="overline" color="text.secondary">Pending checks</Typography>
                <Typography variant="h4" fontWeight={700}>{pending}</Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        <Card variant="outlined">
          <CardContent>
            <Typography variant="h6" gutterBottom>Tool categories</Typography>
            {categoryEntries.length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                No CNCF tools are registered for this tenant yet.
              </Typography>
            ) : (
              <Grid container spacing={2}>
                {categoryEntries.map(([category, names]) => (
                  <Grid item xs={12} md={6} key={category}>
                    <Card variant="outlined">
                      <CardContent>
                        <Typography variant="subtitle2" gutterBottom sx={{ textTransform: 'capitalize' }}>
                          {category.replace(/_/g, ' ')}
                        </Typography>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                          {names.map((name) => (
                            <Chip key={name} label={name} size="small" variant="outlined" />
                          ))}
                        </Box>
                      </CardContent>
                    </Card>
                  </Grid>
                ))}
              </Grid>
            )}
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardContent>
            <Typography variant="h6" gutterBottom>Registered tool status</Typography>
            {tools.length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                Register a tool through <code>POST /api/v1/cncf/tools</code> to see its status here.
              </Typography>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Tool</TableCell>
                      <TableCell>Type</TableCell>
                      <TableCell>Version</TableCell>
                      <TableCell>Endpoint</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Last health check</TableCell>
                      <TableCell align="right">Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {tools.map((tool) => (
                      <TableRow key={tool.id} hover>
                        <TableCell><Typography variant="body2" fontWeight={600}>{tool.tool_name}</Typography></TableCell>
                        <TableCell sx={{ textTransform: 'capitalize' }}>{(tool.tool_type || '—').replace(/_/g, ' ')}</TableCell>
                        <TableCell>{tool.version || '—'}</TableCell>
                        <TableCell>
                          <Typography variant="caption" fontFamily="monospace" noWrap sx={{ maxWidth: 220, display: 'block' }}>
                            {tool.endpoint || '—'}
                          </Typography>
                        </TableCell>
                        <TableCell><ToolStatusChip status={normalizeToolStatus(tool.status)} /></TableCell>
                        <TableCell>{formatDate(tool.last_health_check)}</TableCell>
                        <TableCell align="right">
                          <Tooltip title="Request a health check">
                            <span>
                              <IconButton
                                size="small"
                                onClick={() => handleHealthCheck(tool)}
                                disabled={checkingId === tool.id}
                              >
                                {checkingId === tool.id ? <LinearProgress sx={{ width: 18 }} /> : <Sync fontSize="small" />}
                              </IconButton>
                            </span>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardContent>
            <Typography variant="h6" gutterBottom>Observability status</Typography>
            <Grid container spacing={2}>
              {['metrics', 'tracing', 'logging'].map((key) => (
                <Grid item xs={12} md={4} key={key}>
                  <Card variant="outlined">
                    <CardContent sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Typography sx={{ textTransform: 'capitalize' }}>{key}</Typography>
                      <ObservabilityChip value={observability[key]} />
                    </CardContent>
                  </Card>
                </Grid>
              ))}
            </Grid>
          </CardContent>
        </Card>
      </Stack>
    </PageFrame>
  );
};

export default CNCF;
