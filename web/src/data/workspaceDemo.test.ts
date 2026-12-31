import { normalizeSummary } from './workspaceDemo';

describe('normalizeSummary', () => {
  beforeEach(() => localStorage.clear());

  it('does not fill a real workspace with sample values', () => {
    const summary = normalizeSummary({ total_assets: 1, source: 'cbom_scans', by_category: { cryptographic: 1 }, by_cloud_provider: { discovered: 1 } });
    expect(summary).toMatchObject({ total_assets: 1, compliance_score: 0, vulnerable_assets: 0 });
    expect(summary.by_cloud_provider).toEqual({ discovered: 1 });
    expect(summary.by_category.compute).toBe(0);
  });
});
