import { getEnterpriseSimulation } from './simulation';
import { calculatePostureScore } from './scoring';
import { PROVENANCE } from './sources';
import type { DashboardViewModel } from './types';
import { chartTheme } from '../../theme/chartTheme';
import dashboardDesign from '../../theme/dashboardDesign';
import designSystem from '../../theme/designSystem';

type ApiBundle = {
  summary?: any;
  assets?: any[];
  resources?: any;
  events?: any;
  compliance?: any;
  cspm?: any;
  analytics?: any;
  benchmarks?: any;
  timeRange?: '7d' | '30d';
};

function hasLiveTelemetry(api: ApiBundle): boolean {
  const source = String(api.summary?.source || api.resources?.source || '');
  const simulated = [api.summary, api.resources, api.assets].some((part: any) =>
    part?.dataset === 'simulated' || part?.data_kind === 'demo');
  if (simulated || source === 'none' || source === 'enterprise_simulation' || source.startsWith('demo') || api.summary?.demo_mode || api.resources?.demo_mode) {
    return false;
  }
  if (source === 'cbom_scans' && Number(api.summary?.total_assets) > 0) return true;
  if ((api.assets?.length || 0) > 12) return true;
  if (Number(api.resources?.total_resources) > 250 && api.resources?.security_findings) return true;
  if ((api.cspm as any)?.health_score && Number(api.summary?.total_assets) > 20) return true;
  return false;
}

function attachScanAccents(vm: DashboardViewModel): DashboardViewModel {
  vm.liveScanMetrics = vm.liveScanMetrics.map((m) => {
    if (m.id === 'active') return { ...m, accent: chartTheme.live };
    if (m.id === 'findings') {
      const n = typeof m.value === 'number' ? m.value : Number(String(m.value).replace(/[^\d.]/g, ''));
      return { ...m, accent: n > 20 ? dashboardDesign.severity.high : designSystem.proBlue.textPrimary };
    }
    if (m.id === 'coverage') return { ...m, accent: designSystem.proBlue.accentLight };
    return m;
  });
  return vm;
}

/** Same shape as the simulation with every figure and list cleared. */
function emptyViewModel(sim: DashboardViewModel): DashboardViewModel {
  const clear = (value: unknown): unknown => {
    if (typeof value === 'number') return 0;
    if (Array.isArray(value)) return [];
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clear(v)]));
    }
    return value;
  };
  return {
    ...(clear(sim) as DashboardViewModel),
    industryBenchmarks: sim.industryBenchmarks,
    provenance: sim.provenance,
  };
}

function countBy(assets: any[], key: (asset: any) => unknown): Array<{ name: string; value: number }> {
  const counts = new Map<string, number>();
  for (const asset of assets) {
    const name = String(key(asset) || 'unknown');
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  return Array.from(counts, ([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
}

export function buildDashboardViewModel(api: ApiBundle): DashboardViewModel {
  const timeRange = api.timeRange || '7d';
  const sim = getEnterpriseSimulation({ timeRange });

  if (!hasLiveTelemetry(api)) {
    return attachScanAccents(sim);
  }

  const blank = emptyViewModel(sim);
  const assets = api.assets || [];
  const riskCount = (level: string) =>
    assets.filter((a: any) => String(a.risk_level || a.riskLevel || '').toUpperCase() === level).length;
  const findings = api.resources?.security_findings || {
    critical: riskCount('CRITICAL'), high: riskCount('HIGH'), medium: riskCount('MEDIUM'), low: riskCount('LOW'),
  };
  const openCritical = Number(findings.critical ?? 0);
  const openHigh = Number(findings.high ?? 0);
  const totalAssets = Number(api.resources?.total_resources || api.summary?.total_assets || assets.length);
  const exposed = Number((api.cspm as any)?.at_risk_data ?? 0);
  const quantumSafe = assets.filter((a: any) => a.quantum_safe || a.quantumSafe).length;
  const posture = calculatePostureScore({
    assets: totalAssets || 1,
    openCritical,
    openHigh,
    exposed,
    kevOpen: Number((api.resources as any)?.active_threats ?? 0),
    failedCriticalControls: 0,
    quantumUnsafeShare: assets.length ? (assets.length - quantumSafe) / assets.length : 0,
  });

  const live: DashboardViewModel = {
    ...blank,
    dataMode: 'live',
    environmentLabel: 'Connected environment',
    posture,
    totals: {
      ...blank.totals,
      assets: totalAssets,
      exposed,
      criticalAssets: riskCount('CRITICAL'),
      pqc: { quantumSafe, vulnerable: assets.length - quantumSafe, inMigration: 0 },
      findings: {
        critical: openCritical,
        high: openHigh,
        medium: Number(findings.medium ?? 0),
        low: Number(findings.low ?? 0),
      },
      open: {
        critical: openCritical,
        high: openHigh,
        medium: Number(findings.medium ?? 0),
        low: Number(findings.low ?? 0),
      },
      findingsOpen: openCritical + openHigh + Number(findings.medium ?? 0) + Number(findings.low ?? 0),
    },
    algorithmData: countBy(assets, (a) => a.algorithm || a.crypto_algorithm),
    providerData: countBy(assets, (a) => a.cloud_provider).map((p) => ({ ...p, name: p.name.toUpperCase() })),
    riskData: countBy(assets, (a) => a.risk_level || a.riskLevel),
    provenance: {
      ...blank.provenance,
      environment: PROVENANCE.live,
      posture: PROVENANCE.calculated,
    },
  };

  if (api.resources?.by_provider && Object.keys(api.resources.by_provider).length) {
    live.providerData = Object.entries(api.resources.by_provider).filter(([, value]) => Number(value) > 0).map(([name, value]) => ({
      name: name.toUpperCase() === 'KUBERNETES' ? 'K8s' : String(name).toUpperCase(),
      value: value as number,
    }));
  }

  const dashboards = api.compliance?.dashboards;
  if (Array.isArray(dashboards) && dashboards.length) {
    live.frameworks = sim.frameworks.filter((fw) => dashboards.some((d: any) =>
      String(d.framework || d.id || d.name || '').toLowerCase().includes(fw.id))).map((fw) => {
      const match = dashboards.find((d: any) =>
        String(d.framework || d.id || d.name || '').toLowerCase().includes(fw.id),
      );
      return match ? { ...fw, score: match.score ?? match.compliance_score ?? fw.score } : fw;
    });
    live.complianceAvg = Math.round(
      (live.frameworks.reduce((s, f) => s + f.score, 0) / Math.max(1, live.frameworks.length)) * 10,
    ) / 10;
  }

  const apiTrend = (api.analytics as any)?.posture_trend ?? (api.analytics as any)?.trend;
  if (Array.isArray(apiTrend) && apiTrend.length) {
    live.postureTrend = apiTrend.map((p: any) => ({
      label: p.label || p.date,
      score: p.score ?? p.value,
      findings: p.findings ?? live.totals.findingsOpen,
      scans: p.scans ?? 0,
    }));
  }

  if (api.events?.events?.length) {
    live.feed = api.events.events.slice(0, 8).map((e: any, i: number) => ({
      time: e.created_at || 'now',
      severity: e.severity || 'low',
      message: e.message || e.description || '',
      findingId: e.id || `live-${i}`,
    }));
  }

  live.liveScanMetrics = [
    { id: 'active', label: 'Active Scans', value: live.scans.filter((s) => s.status === 'running').length, hint: 'CBOM · TLS · cloud', live: true },
    { id: 'completed', label: 'Completed (24h)', value: (api.benchmarks as any)?.scans_today ?? live.totals.scansToday, hint: 'Across connected environments' },
    { id: 'findings', label: 'Open findings', value: live.totals.findingsOpen, hint: `${openCritical} critical · ${openHigh} high` },
    { id: 'coverage', label: 'Scan Coverage', value: `${(api.cspm as any)?.scan_coverage ?? live.totals.scanCoverage}%`, hint: 'Assets monitored' },
    { id: 'targets', label: 'Cloud assets', value: totalAssets.toLocaleString(), hint: 'Connected accounts' },
    { id: 'latency', label: 'Avg Scan Time', value: `${(api.benchmarks as any)?.scan_time_seconds ?? live.totals.avgScanSeconds}s`, hint: 'Per job' },
  ];

  return attachScanAccents(live);
}
