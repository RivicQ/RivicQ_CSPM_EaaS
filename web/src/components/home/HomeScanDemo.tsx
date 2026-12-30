import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Chip,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { ArrowForward, GitHub } from '@mui/icons-material';
import { useAuth } from '../../context/AuthContext';
import { cbomService, gitHubScanService } from '../../services/api';
import HomeScanReport, { HomeScanReportData } from './HomeScanReport';
import PublicEngineNotice from '../brand/PublicEngineNotice';
import { LoadingButton } from '../ui';
import { MotionSection } from '../../motion/primitives';
import { tokens } from '../../theme/tokens';
import { NEBULA } from '../../theme/nebulaSurfaces';
import { PRISM } from '../../theme/prism';
import {
  PUBLIC_ENGINE_CHIP_DEMO,
  PUBLIC_ENGINE_CHIP_LIVE,
} from '../../data/publicInfrastructure';

type ScanStatus = 'idle' | 'scanning' | 'complete' | 'error';

const buildReport = (target: string, data: any): HomeScanReportData => {
  const findings = data?.findings || data?.summary || {};
  const findingItems = data?.finding_items || data?.detections || data?.intel_findings || [];
  const resources = data?.resources || {};
  const qiskit = data?.qiskit || {};
  const audit = data?.audit_score || {};
  return {
    target,
    score: data?.security_score ?? data?.score ?? audit.overall ?? findings?.score,
    severity: {
      critical: findings.critical ?? data?.critical,
      high: findings.high ?? data?.high,
      medium: findings.medium ?? data?.medium,
      low: findings.low ?? data?.low,
    },
    quantumRisk: data?.quantum_risk ?? data?.quantumRisk ?? audit.quantum_risk,
    qiskitEstate: qiskit.estate_score ?? audit.qiskit_estate,
    auditScore: audit.overall,
    policyGate: data?.gate?.decision ?? audit.policy_gate,
    resources,
    detections: (Array.isArray(findingItems) ? findingItems : []).slice(0, 12).map((f: any) => ({
      title: f.title || f.algorithm || f.finding_type || 'Finding',
      severity: f.severity,
      protocol: f.protocol || f.scanner,
    })),
    algorithms: (data?.algorithms || data?.crypto_findings || qiskit.algorithms || [])
      .slice(0, 12)
      .map((a: any) => ({
        name: a.name || a.algorithm,
        count: a.count,
        quantumSafe: a.quantum_safe ?? a.quantumSafe,
        attackClass: a.attack_class || a.attackClass,
      })),
  };
};

const isWebsiteTarget = (value: string) =>
  /^(https?:\/\/|www\.)/i.test(value) || /^[\w.-]+\.[a-z]{2,}(:\d+)?(\/.*)?$/i.test(value);

/**
 * The interactive scan panel used in the homepage showcase. On GitHub Pages
 * it starts the labelled in-browser demo; with a deployed API it runs a
 * scoped scan against the public target the visitor entered.
 */
const HomeScanDemo: React.FC = () => {
  const navigate = useNavigate();
  const { backendReachable, demoLogin, isDemo } = useAuth();
  const [scanStatus, setScanStatus] = React.useState<ScanStatus>('idle');
  const [repoUrl, setRepoUrl] = React.useState('');
  const [progress, setProgress] = React.useState(0);
  const [report, setReport] = React.useState<HomeScanReportData | null>(null);

  const handleScan = async () => {
    const target = repoUrl.trim() || (!backendReachable ? 'https://demo.example.com' : '');
    if (!target) return;
    if (!repoUrl.trim() && !backendReachable) setRepoUrl(target);

    if (!backendReachable) {
      setScanStatus('scanning');
      setProgress(10);
      setReport(null);
      try {
        if (!isDemo) await demoLogin('community');
        navigate(`/scanner?target=${encodeURIComponent(target)}&autostart=1`);
      } catch {
        setScanStatus('error');
        setProgress(0);
      }
      return;
    }

    setScanStatus('scanning');
    setProgress(5);
    setReport(null);

    const githubSpec = (() => {
      const m = target.match(/github\.com[:/]+([^/]+)\/([^/#\s]+)/i);
      if (m) return `${m[1]}/${m[2].replace(/\.git$/, '')}`;
      if (/^[\w.-]+\/[\w.-]+$/.test(target)) return target;
      return '';
    })();
    try {
      if (githubSpec) {
        const resp = await gitHubScanService.scanRepos([githubSpec], 'full', false);
        const scanId = resp.data.scan_id;
        let ticks = 0;
        const interval = setInterval(async () => {
          ticks += 1;
          try {
            const statusResp = await gitHubScanService.getScanStatus(scanId);
            const status = statusResp.data;
            setProgress(Math.min(95, ticks * 12));
            const done = ['completed', 'failed', 'completed_with_warnings', 'partial'].includes(status.status);
            if (done || ticks > 40) {
              clearInterval(interval);
              if (status.status === 'failed') {
                setScanStatus('error');
                return;
              }
              const repo = status.repos?.[0] || status;
              setReport(buildReport(githubSpec, {
                findings: repo.summary,
                algorithms: repo.cbom,
                quantum_risk: repo.pqc_readiness != null ? 100 - repo.pqc_readiness : undefined,
                score: repo.pqc_readiness,
              }));
              setScanStatus('complete');
              setProgress(100);
            }
          } catch {
            clearInterval(interval);
            setScanStatus('error');
          }
        }, 1500);
        return;
      }
      const scanTarget = githubSpec ? `https://github.com/${githubSpec}` : target;
      const resp = await cbomService.triggerScan(scanTarget, isWebsiteTarget(scanTarget) || Boolean(githubSpec) ? 'website' : 'cbom');
      const scanId = resp.data.scan_id;
      let ticks = 0;
      const interval = setInterval(async () => {
        ticks += 1;
        try {
          const statusResp = await cbomService.getScanStatus(scanId);
          const status = statusResp.data;
          setProgress(status.progress || Math.min(90, ticks * 12));
          if (status.status === 'completed' || status.status === 'failed') {
            clearInterval(interval);
            if (status.status === 'completed') {
              try {
                const [reportResp, intelResp, qiskitResp] = await Promise.all([
                  cbomService.getScanReport(scanId).catch(() => null),
                  cbomService.getScanIntelligence(scanId).catch(() => null),
                  cbomService.getScanQiskit(scanId).catch(() => null),
                ]);
                const reportData = reportResp?.data || status;
                const intel = intelResp?.data || {};
                const qiskitPayload = qiskitResp?.data || {};
                setReport(buildReport(target, {
                  ...status,
                  ...reportData,
                  findings: status.findings || intel.summary,
                  finding_items: status.finding_items || reportData.findings,
                  resources: status.resources || qiskitPayload.resources,
                  qiskit: qiskitPayload.qiskit || intel.qiskit,
                  audit_score: qiskitPayload.audit_score || intel.audit_score,
                  gate: intel.gate,
                  algorithms: (qiskitPayload.qiskit || intel.qiskit)?.algorithms,
                }));
              } catch {
                setReport(buildReport(target, status));
              }
              setScanStatus('complete');
            } else {
              setScanStatus('error');
            }
          }
        } catch {
          clearInterval(interval);
          setScanStatus('error');
        }
      }, 1500);
    } catch {
      setScanStatus('error');
    }
  };

  return (
    <Box sx={{ mt: 1 }}>
      <Box
        sx={{
          border: '1px solid',
          borderColor: NEBULA.line,
          bgcolor: NEBULA.panel,
          p: { xs: 2, md: 2.5 },
          borderRadius: 3,
        }}
      >
        <MotionSection>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }} flexWrap="wrap" useFlexGap>
            <Typography sx={{ fontFamily: tokens.typography.mono, fontSize: 12, color: NEBULA.muted }}>
              {isDemo || !backendReachable
                ? '$ rivicq · interactive demo · sample data · nothing is claimed as a live result'
                : '$ rivicq scan · public target only · quantum scores come from this scan, not a silent live estate'}
            </Typography>
            <Chip
              size="small"
              label={backendReachable && !isDemo ? PUBLIC_ENGINE_CHIP_LIVE : PUBLIC_ENGINE_CHIP_DEMO}
              color={backendReachable && !isDemo ? 'success' : 'info'}
              variant={backendReachable && !isDemo ? 'outlined' : 'filled'}
            />
          </Stack>
          {!backendReachable && !isDemo && <PublicEngineNotice variant="scan" compact />}
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.25}>
            <TextField
              fullWidth
              placeholder="github.com/org/repo or https://example.com"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <GitHub sx={{ color: NEBULA.muted }} />
                  </InputAdornment>
                ),
              }}
              inputProps={{ 'aria-label': 'Scan target' }}
            />
            <LoadingButton
              type="button"
              variant="contained"
              endIcon={<ArrowForward />}
              onClick={() => { void handleScan(); }}
              loading={scanStatus === 'scanning'}
              loadingText="Scanning…"
              disabled={backendReachable && !repoUrl.trim()}
              sx={{ minWidth: 168, bgcolor: NEBULA.accent, color: PRISM.dark.text }}
              aria-label={backendReachable ? 'Run scan' : 'Run demo scan'}
            >
              {backendReachable ? 'Run scan' : 'Run demo scan'}
            </LoadingButton>
          </Stack>
          {!backendReachable && (
            <Typography variant="caption" sx={{ display: 'block', mt: 1, color: NEBULA.muted, lineHeight: 1.5 }}>
              {isDemo
                ? 'Interactive demo — labelled sample findings in this browser. Not customer telemetry.'
                : 'No engine on this static build. Run demo scan starts the interactive demo with labelled sample data. Live scans need the API (docs/RENDER.md).'}
            </Typography>
          )}
        </MotionSection>
      </Box>

      {scanStatus !== 'idle' && (
        <Box sx={{ mt: 3 }}>
          <HomeScanReport
            status={scanStatus}
            progress={progress}
            report={report}
            onOpenApp={() => navigate('/register')}
            onRegister={() => navigate('/register')}
          />
        </Box>
      )}
    </Box>
  );
};

export default HomeScanDemo;
