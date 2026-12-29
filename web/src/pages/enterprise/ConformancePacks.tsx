import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Grid,
  LinearProgress,
  Skeleton,
  Typography,
} from '@mui/material';
import { Assessment, PlayArrow } from '@mui/icons-material';
import { tokens } from '../../theme/tokens';
import PageFrame from '../../components/PageFrame';
import { postureService } from '../../services/api';

const FRAMEWORK_NAMES: Record<string, string> = {
  'cis-aws': 'CIS AWS Foundations',
  'cis-azure': 'CIS Azure',
  'cis-gcp': 'CIS Google Cloud',
  nist: 'NIST SP 800-53',
  'nist-800-53': 'NIST SP 800-53 Rev 5',
  soc2: 'SOC 2 Type II',
  'pci-dss': 'PCI DSS 4.0',
  'iso-27001': 'ISO 27001:2022',
  hipaa: 'HIPAA',
  gdpr: 'GDPR',
};

const frameworkLabel = (framework: string): string => {
  const key = (framework || '').toLowerCase();
  if (FRAMEWORK_NAMES[key]) return FRAMEWORK_NAMES[key];
  return key
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.toUpperCase().length <= 4 ? part.toUpperCase() : part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
};

const scoreColor = (score: number): string => {
  if (score >= 80) return tokens.colors.crypto.low;
  if (score >= 60) return tokens.colors.crypto.high;
  return tokens.colors.crypto.critical;
};

const ConformancePacks: React.FC = () => {
  const navigate = useNavigate();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['conformance-packs'],
    queryFn: () => postureService.getConformancePacks().then((r) => r.data),
    refetchInterval: 60_000,
  });

  const dashboards: any[] = Array.isArray(data?.dashboards) ? data.dashboards : [];
  const apiError =
    (error as any)?.response?.data?.message ||
    (error as any)?.response?.data?.error ||
    (error as any)?.message ||
    'Unable to load compliance results.';

  return (
    <PageFrame
      eyebrow="Enterprise · Compliance"
      title="Conformance Packs"
      subtitle="Compliance frameworks configured for this tenant, with the latest score recorded by the backend. No packs or control results are synthesized when the backend has not measured them."
      badge="CSPM"
      action={
        <Button variant="contained" startIcon={<PlayArrow />} onClick={() => navigate('/scanner')}>
          Run all assessments
        </Button>
      }
    >
      {isLoading && (
        <Grid container spacing={3} sx={{ mb: 4 }}>
          {[0, 1, 2].map((i) => (
            <Grid item xs={12} sm={6} md={4} key={i}>
              <Skeleton variant="rounded" height={168} />
            </Grid>
          ))}
        </Grid>
      )}

      {isError && (
        <Alert
          severity="error"
          sx={{ mb: 3 }}
          action={<Button color="inherit" size="small" onClick={() => refetch()}>Retry</Button>}
        >
          {apiError}
        </Alert>
      )}

      {!isLoading && !isError && dashboards.length === 0 && (
        <Card variant="outlined" sx={{ mb: 3 }}>
          <CardContent>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1 }}>
              <Avatar sx={{ bgcolor: `${tokens.colors.crypto.info}22`, color: tokens.colors.crypto.info }}>
                <Assessment />
              </Avatar>
              <Typography variant="h6" fontWeight={700}>No conformance packs configured</Typography>
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              No compliance frameworks are registered for this tenant yet. Configure frameworks and run an assessment to see scores and control results here.
            </Typography>
            <Button variant="outlined" size="small" startIcon={<PlayArrow />} onClick={() => navigate('/scanner')}>
              Run an assessment
            </Button>
          </CardContent>
        </Card>
      )}

      {dashboards.length > 0 && (
        <Grid container spacing={3} sx={{ mb: 4 }}>
          {dashboards.map((d) => {
            const framework = String(d.framework || 'unknown');
            const score = Number(d.score) || 0;
            const color = scoreColor(score);
            return (
              <Grid item xs={12} sm={6} md={4} key={framework}>
                <Card sx={{ height: '100%' }}>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
                      <Avatar sx={{ bgcolor: `${color}22`, color }}><Assessment /></Avatar>
                      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                        <Typography variant="subtitle1" fontWeight={700} sx={{ color: tokens.colors.text.primary }} noWrap>
                          {frameworkLabel(framework)}
                        </Typography>
                        <Typography variant="caption" sx={{ color: tokens.colors.text.secondary }} noWrap>
                          Status: {d.status || 'unknown'}
                        </Typography>
                      </Box>
                      <Chip
                        label={`${score}%`}
                        size="small"
                        sx={{ bgcolor: `${color}22`, color, fontWeight: 800 }}
                      />
                    </Box>
                    <LinearProgress
                      variant="determinate"
                      value={Math.max(0, Math.min(100, score))}
                      sx={{ height: 8, mb: 2, '& .MuiLinearProgress-bar': { backgroundColor: color } }}
                    />
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Typography variant="caption" sx={{ color: tokens.colors.text.muted }}>
                        {d.last_audit ? `Last audit: ${new Date(d.last_audit).toLocaleDateString()}` : 'No audit recorded'}
                      </Typography>
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => navigate(`/scanner?framework=${encodeURIComponent(framework)}`)}
                      >
                        Run assessment
                      </Button>
                    </Box>
                  </CardContent>
                </Card>
              </Grid>
            );
          })}
        </Grid>
      )}
    </PageFrame>
  );
};

export default ConformancePacks;
