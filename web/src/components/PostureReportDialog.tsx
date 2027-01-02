import React, { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, Stack,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography,
} from '@mui/material';
import { integrationService } from '../services/api';

interface PostureReport {
  account: string;
  status: 'complete' | 'partial';
  regions?: string[];
  completed_at: string;
  summary: {
    assets: number; findings: number; high: number; medium: number; low: number;
    quantum_vulnerable_assets: number; checks_failed: number;
  };
  findings: Array<{
    id: string; severity: string; title: string; description: string; resource: string; region?: string; remediation: string;
  }>;
  checks: Array<{ service: string; region?: string; status: string; message?: string }>;
}

const SEVERITY_COLOR: Record<string, 'error' | 'warning' | 'info'> = { high: 'error', medium: 'warning', low: 'info' };

// Four columns do not fit on a phone, so each finding becomes a block there.
const STACK_ON_PHONES = {
  '& thead': { display: { xs: 'none', md: 'table-header-group' } },
  '& tbody tr': { display: { xs: 'block', md: 'table-row' }, py: { xs: 1, md: 0 }, borderBottom: 1, borderColor: 'divider' },
  '& tbody td': { display: { xs: 'block', md: 'table-cell' }, border: 0, py: { xs: 0.5, md: 1 } },
  '& th:nth-of-type(3)': { width: '28%' },
};

const PostureReportDialog: React.FC<{ connector: { id: string; name: string } | null; onClose: () => void }> = ({ connector, onClose }) => {
  const [report, setReport] = useState<PostureReport | null>(null);
  const [error, setError] = useState<{ severity: 'info' | 'error'; message: string } | null>(null);

  useEffect(() => {
    setReport(null);
    setError(null);
    if (!connector) return undefined;
    let cancelled = false;
    integrationService.connectorReport(connector.id)
      .then((res) => { if (!cancelled) setReport(res.data.report); })
      .catch((e) => { if (!cancelled) setError({
        severity: e?.response?.data?.error === 'report_not_found' ? 'info' : 'error',
        message: e?.response?.data?.message || 'Failed to load the scan report.',
      }); });
    return () => { cancelled = true; };
  }, [connector]);

  const failed = (report?.checks || []).filter((c) => c.status !== 'ok');

  return (
    <Dialog open={!!connector} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>Scan report: {connector?.name}</DialogTitle>
      <DialogContent dividers>
        {!report && !error && <LinearProgress />}
        {error && <Alert severity={error.severity}>{error.message}</Alert>}
        {report && (
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">
              AWS account {report.account} · {(report.regions || []).length} region(s) · {new Date(report.completed_at).toLocaleString()}
            </Typography>
            <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
              <Chip label={`${report.summary.assets} resources`} />
              <Chip color="error" label={`${report.summary.high} high`} />
              <Chip color="warning" label={`${report.summary.medium} medium`} />
              <Chip color="info" label={`${report.summary.low} low`} />
              <Chip variant="outlined" label={`${report.summary.quantum_vulnerable_assets} quantum-vulnerable keys and certificates`} />
            </Stack>
            {failed.length > 0 && (
              <Alert severity="warning">
                {failed.length} check(s) could not be read, so this report is incomplete.
                <Box component="ul" tabIndex={0} aria-label="Checks that could not be read" sx={{ pl: 2, mb: 0, maxHeight: 160, overflow: 'auto' }}>
                  {failed.map((c, i) => (
                    <li key={i}>
                      <Typography variant="caption" sx={{ overflowWrap: 'anywhere' }}>
                        {c.service}{c.region ? ` (${c.region})` : ''}: {c.status === 'denied' ? 'permission denied. ' : ''}{c.message}
                      </Typography>
                    </li>
                  ))}
                </Box>
              </Alert>
            )}
            {report.findings.length === 0 ? (
              <Alert severity={failed.length > 0 ? 'info' : 'success'}>No findings in the services that were read.</Alert>
            ) : (
              <TableContainer>
                <Table size="small" sx={STACK_ON_PHONES}>
                  <TableHead>
                    <TableRow>
                      <TableCell>Severity</TableCell>
                      <TableCell>Finding</TableCell>
                      <TableCell>Resource</TableCell>
                      <TableCell>How to fix</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {report.findings.map((f) => (
                      <TableRow key={f.id}>
                        <TableCell><Chip size="small" color={SEVERITY_COLOR[f.severity] || 'info'} label={f.severity} /></TableCell>
                        <TableCell>
                          <Typography variant="body2" fontWeight={600}>{f.title}</Typography>
                          <Typography variant="caption" color="text.secondary">{f.description}</Typography>
                        </TableCell>
                        <TableCell sx={{ overflowWrap: 'anywhere' }}>
                          <Typography variant="caption" fontFamily="monospace" display="block">{f.resource}</Typography>
                          <Typography variant="caption" color="text.secondary">{f.region}</Typography>
                        </TableCell>
                        <TableCell><Typography variant="caption">{f.remediation}</Typography></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
};

export default PostureReportDialog;
