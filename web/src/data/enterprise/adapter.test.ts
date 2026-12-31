import { buildDashboardViewModel } from './adapter';

const asset = { id: '1', algorithm: 'RSA-2048', risk_level: 'HIGH', quantum_safe: false, cloud_provider: 'discovered' };

describe('buildDashboardViewModel', () => {
  it('never labels simulated or empty data as live', () => {
    const many = Array.from({ length: 36 }, () => asset);
    expect(buildDashboardViewModel({ assets: many, summary: { source: 'demo_simulation', data_kind: 'demo', total_assets: 36 } }).dataMode).toBe('demo');
    expect(buildDashboardViewModel({ assets: [], summary: { source: 'none', total_assets: 0 } }).dataMode).toBe('demo');
  });

  it('builds the live view from scan data only', () => {
    const model = buildDashboardViewModel({
      assets: [asset],
      summary: { source: 'cbom_scans', total_assets: 1 },
      resources: { total_resources: 0, by_provider: {}, source: 'none' },
    });
    expect(model.dataMode).toBe('live');
    expect(model.totals).toMatchObject({ assets: 1, accounts: 0, clusters: 0, findingsResolved: 0, findingsOpen: 1 });
    expect(model.totals.open).toEqual({ critical: 0, high: 1, medium: 0, low: 0 });
    expect(model.totals.pqc).toEqual({ quantumSafe: 0, vulnerable: 1, inMigration: 0 });
    expect(model.algorithmData).toEqual([{ name: 'RSA-2048', value: 1 }]);
    expect([model.feed, model.scans, model.openFindings, model.frameworks, model.postureTrend]).toEqual([[], [], [], [], []]);
  });
});
