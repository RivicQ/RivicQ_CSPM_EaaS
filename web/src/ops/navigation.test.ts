import { breadcrumbFor, titleFor } from './navigation';

describe('ops navigation', () => {
  it('builds breadcrumbs for findings and assets', () => {
    const f = breadcrumbFor('/findings');
    expect(f.some((c) => c.label === 'Findings')).toBe(true);
    const a = breadcrumbFor('/assets/abc');
    expect(a.map((c) => c.label)).toEqual(['RivicQ', 'Discovery', 'Assets', 'Asset']);
  });

  it('builds breadcrumbs for enterprise and demo routes', () => {
    expect(breadcrumbFor('/enterprise/ibmcloud').map((c) => c.label)).toEqual([
      'RivicQ',
      'Enterprise',
      'IBM Cloud',
    ]);
    expect(breadcrumbFor('/demo').map((c) => c.label)).toEqual(['RivicQ', 'Overview', 'Demo trail']);
  });

  it('titles known routes', () => {
    expect(titleFor('/findings')).toBe('Findings');
    expect(titleFor('/scanner')).toBe('Scans');
    expect(titleFor('/enterprise/awscloud')).toBe('AWS Cloud');
    expect(titleFor('/modules/pki')).toBe('Security Module');
  });
});
