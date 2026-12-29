import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  CardContent,
  Chip,
  Grid,
  LinearProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { Refresh, Security } from '@mui/icons-material';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import PageFrame from '../../components/PageFrame';
import { terraformService } from '../../services/api';
import { tokens } from '../../theme/tokens';

const apiErrorMessage = (error: unknown, fallback: string): string => {
  const e = error as any;
  return e?.response?.data?.message || e?.response?.data?.error || e?.message || fallback;
};

const formatDate = (value?: string | null): string => {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString();
};

const getSeverityColor = (severity?: string) => {
  switch ((severity || '').toUpperCase()) {
    case 'CRITICAL': return 'error';
    case 'HIGH': return 'warning';
    case 'MEDIUM': return 'info';
    default: return 'default';
  }
};

const TerraformIaC: React.FC = () => {
  const [resources, setResources] = useState<any[]>([]);
  const [findings, setFindings] = useState<any[]>([]);
  const [violations, setViolations] = useState<any[]>([]);
  const [workspaces, setWorkspaces] = useState<any[]>([]);
  const [workspaceMessage, setWorkspaceMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState<{ severity: 'success' | 'error' | 'warning'; message: string } | null>(null);

  const loadTerraformData = useCallback(async () => {
    setLoading(true);
    const [resourcesRes, findingsRes, violationsRes, workspacesRes] = await Promise.allSettled([
      terraformService.getResources(),
      terraformService.getSecurityFindings(),
      terraformService.getComplianceViolations(),
      terraformService.getWorkspaces(),
    ]);

    const problems: string[] = [];

    if (resourcesRes.status === 'fulfilled') {
      setResources(resourcesRes.value.data?.resources || []);
    } else {
      setResources([]);
      problems.push(apiErrorMessage(resourcesRes.reason, 'Terraform resources are unavailable.'));
    }

    if (findingsRes.status === 'fulfilled') {
      setFindings(findingsRes.value.data?.findings || []);
    } else {
      setFindings([]);
      problems.push(apiErrorMessage(findingsRes.reason, 'Terraform security findings are unavailable.'));
    }

    if (violationsRes.status === 'fulfilled') {
      setViolations(violationsRes.value.data?.violations || []);
    } else {
      setViolations([]);
      problems.push(apiErrorMessage(violationsRes.reason, 'Terraform compliance violations are unavailable.'));
    }

    if (workspacesRes.status === 'fulfilled') {
      setWorkspaces(workspacesRes.value.data?.workspaces || []);
      setWorkspaceMessage(workspacesRes.value.data?.message || null);
    } else {
      setWorkspaces([]);
      setWorkspaceMessage(apiErrorMessage(workspacesRes.reason, 'Terraform workspaces are unavailable.'));
    }

    setErrors(Array.from(new Set(problems)));
    setLoading(false);
  }, []);

  useEffect(() => {
    loadTerraformData();
  }, [loadTerraformData]);

  const handleScan = async () => {
    setScanning(true);
    setNotice(null);
    try {
      await terraformService.scanResources({});
      setNotice({ severity: 'success', message: 'Terraform scan completed.' });
    } catch (e) {
      setNotice({ severity: 'warning', message: apiErrorMessage(e, 'Terraform scan is unavailable in this deployment.') });
    } finally {
      setScanning(false);
      await loadTerraformData();
    }
  };

  const criticalCount = findings.filter((f) => (f.severity || '').toUpperCase() === 'CRITICAL').length;
  const highCount = findings.filter((f) => (f.severity || '').toUpperCase() === 'HIGH').length;
  const severityData = [
    { name: 'Critical', count: criticalCount, color: tokens.colors.crypto.critical },
    { name: 'High', count: highCount, color: tokens.colors.crypto.high },
    { name: 'Medium', count: findings.filter((f) => (f.severity || '').toUpperCase() === 'MEDIUM').length, color: tokens.colors.crypto.medium },
    { name: 'Low', count: findings.filter((f) => (f.severity || '').toUpperCase() === 'LOW').length, color: tokens.colors.crypto.low },
  ];

  return (
    <PageFrame
      eyebrow="Enterprise · Infrastructure as code"
      title="Terraform IaC Security"
      subtitle="Terraform resources, findings and compliance violations recorded by the backend for this tenant. Counts are never defaulted or padded when the data source is unavailable."
      action={
        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
          <Button variant="outlined" size="small" startIcon={<Refresh />} onClick={loadTerraformData} disabled={loading}>
            Refresh
          </Button>
          <Button variant="contained" size="small" startIcon={<Security />} onClick={handleScan} disabled={scanning}>
            {scanning ? 'Scanning…' : 'Run security scan'}
          </Button>
        </Stack>
      }
    >
      <Stack spacing={2}>
        {loading && <LinearProgress />}
        {errors.length > 0 && (
          <Alert severity="warning">
            {errors.map((message) => (
              <Typography variant="body2" key={message}>{message}</Typography>
            ))}
          </Alert>
        )}
        {notice && <Alert severity={notice.severity} onClose={() => setNotice(null)}>{notice.message}</Alert>}

        <Grid container spacing={2}>
          <Grid item xs={12} sm={6} md={3}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="overline" color="text.secondary">Terraform resources</Typography>
                <Typography variant="h4" fontWeight={700}>{resources.length}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="overline" color="text.secondary">Security findings</Typography>
                <Typography variant="h4" fontWeight={700} color={findings.length > 0 ? 'error.main' : 'text.primary'}>{findings.length}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="overline" color="text.secondary">Critical / high</Typography>
                <Typography variant="h4" fontWeight={700}>{criticalCount} / {highCount}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="overline" color="text.secondary">Compliance violations</Typography>
                <Typography variant="h4" fontWeight={700} color={violations.length > 0 ? 'warning.main' : 'text.primary'}>{violations.length}</Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        <Grid container spacing={2}>
          <Grid item xs={12} md={6}>
            <Card variant="outlined" sx={{ height: '100%' }}>
              <CardContent>
                <Typography variant="h6" gutterBottom>Findings by severity</Typography>
                {findings.length === 0 ? (
                  <Typography variant="body2" color="text.secondary" sx={{ py: 4 }}>
                    No Terraform security findings are recorded for this tenant.
                  </Typography>
                ) : (
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={severityData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count">
                        {severityData.map((entry) => (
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
                <Typography variant="h6" gutterBottom>Workspaces</Typography>
                {workspaces.length === 0 ? (
                  <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                    {workspaceMessage || 'No Terraform workspaces are recorded for this tenant.'}
                  </Typography>
                ) : (
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Workspace</TableCell>
                        <TableCell>Status</TableCell>
                        <TableCell>Last run</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {workspaces.map((ws, idx) => (
                        <TableRow key={ws.id || ws.name || idx}>
                          <TableCell>{ws.name || ws.workspace || ws.id}</TableCell>
                          <TableCell>{ws.status ? <Chip size="small" label={ws.status} variant="outlined" /> : '—'}</TableCell>
                          <TableCell>{formatDate(ws.last_run_at || ws.updated_at)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        <Typography variant="h6">Security findings</Typography>
        <Card variant="outlined">
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Rule ID</TableCell>
                  <TableCell>Title</TableCell>
                  <TableCell>Severity</TableCell>
                  <TableCell>Resource</TableCell>
                  <TableCell>Provider</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {findings.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5}>
                      <Typography variant="body2" color="text.secondary">No Terraform security findings recorded.</Typography>
                    </TableCell>
                  </TableRow>
                ) : findings.map((finding, idx) => (
                  <TableRow key={finding.id || finding.rule_id || idx} hover>
                    <TableCell><Typography variant="body2" fontFamily="monospace">{finding.rule_id || '—'}</Typography></TableCell>
                    <TableCell>{finding.title || '—'}</TableCell>
                    <TableCell>
                      <Chip label={finding.severity || 'UNKNOWN'} color={getSeverityColor(finding.severity) as any} size="small" />
                    </TableCell>
                    <TableCell><Typography variant="body2" fontFamily="monospace">{finding.resource || '—'}</Typography></TableCell>
                    <TableCell>{finding.provider ? <Chip label={finding.provider.toUpperCase()} size="small" variant="outlined" /> : '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>

        <Typography variant="h6">Compliance violations</Typography>
        <Card variant="outlined">
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Control ID</TableCell>
                  <TableCell>Framework</TableCell>
                  <TableCell>Severity</TableCell>
                  <TableCell>Resource</TableCell>
                  <TableCell>Message</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {violations.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5}>
                      <Typography variant="body2" color="text.secondary">No Terraform compliance violations recorded.</Typography>
                    </TableCell>
                  </TableRow>
                ) : violations.map((violation, idx) => (
                  <TableRow key={violation.id || violation.control_id || idx} hover>
                    <TableCell>{violation.control_id || '—'}</TableCell>
                    <TableCell>
                      {violation.framework ? <Chip label={violation.framework.toUpperCase()} size="small" variant="outlined" /> : '—'}
                    </TableCell>
                    <TableCell>
                      <Chip label={violation.severity || 'UNKNOWN'} color={getSeverityColor(violation.severity) as any} size="small" />
                    </TableCell>
                    <TableCell><Typography variant="body2" fontFamily="monospace">{violation.resource || '—'}</Typography></TableCell>
                    <TableCell>{violation.message || '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      </Stack>
    </PageFrame>
  );
};

export default TerraformIaC;
