export type OpsPersona = 'ciso' | 'analyst' | 'engineer';

const STORAGE_ITEM = 'rivicq.ops.persona';

export function loadPersona(): OpsPersona {
  try {
    const v = localStorage.getItem(STORAGE_ITEM);
    if (v === 'ciso' || v === 'analyst' || v === 'engineer') return v;
  } catch {
    /* ignore */
  }
  return 'analyst';
}

export function persistPersona(p: OpsPersona) {
  try {
    localStorage.setItem(STORAGE_ITEM, p);
  } catch {
    /* ignore */
  }
}

export const PERSONA_LABEL: Record<OpsPersona, string> = {
  ciso: 'CISO',
  analyst: 'Analyst',
  engineer: 'Engineer',
};

export const PERSONA_HELP: Record<OpsPersona, string> = {
  ciso: 'Risk, quantum readiness, compliance mappings, and reports. Scanner internals stay off this layout.',
  analyst: 'Findings, evidence, assets, and scans for investigation.',
  engineer: 'CLI/CI scanners, policy gates, pipeline, and PATH tools.',
};
