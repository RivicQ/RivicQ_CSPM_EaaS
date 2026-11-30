import React from 'react';
import { Box, Stack, Typography } from '@mui/material';
import {
  FactCheck, Hub, Memory, Psychology, GitHub, AccountTree,
} from '@mui/icons-material';
import { motion, useReducedMotion } from 'framer-motion';
import dashboardDesign from '../../theme/dashboardDesign';
import designSystem from '../../theme/designSystem';
import { archifyChipTypographySx, NEBULA } from '../../theme/nebulaSurfaces';
import { tokens } from '../../theme/tokens';

type Capability = {
  label: string;
  hint: string;
  maturity: string;
  icon: React.ReactNode;
  path: string;
  accent: string;
};

const CAPABILITIES: Capability[] = [
  { label: 'CBOM', hint: 'Cryptographic inventory', maturity: 'Beta implemented', icon: <AccountTree />, path: '/bom', accent: tokens.colors.rivicq[500] },
  { label: 'SBOM', hint: 'Software + crypto libraries', maturity: 'Beta implemented', icon: <GitHub />, path: '/bom', accent: tokens.colors.crypto.quantum },
  { label: 'Scanner', hint: 'Website, host, repo scans', maturity: 'Beta implemented', icon: <Memory />, path: '/scanner', accent: tokens.colors.crypto.quantum },
  { label: 'PQC', hint: 'Planning, not key rotation', maturity: 'Experimental', icon: <Psychology />, path: '/migration', accent: tokens.colors.rivicq[500] },
  { label: 'Governance', hint: 'Control mapping', maturity: 'Beta implemented', icon: <FactCheck />, path: '/governance', accent: tokens.colors.crypto.low },
  { label: 'Pipeline', hint: 'Eight-stage DevSecOps', maturity: 'Integration pending', icon: <Hub />, path: '/pipeline', accent: tokens.colors.crypto.info },
];

type CspmCapabilityStripProps = {
  onNavigate: (path: string) => void;
};

const CspmCapabilityStrip: React.FC<CspmCapabilityStripProps> = ({ onNavigate }) => {
  const reduce = useReducedMotion();
  return (
    <Box sx={{ mb: dashboardDesign.layout.sectionGap }}>
      <Stack direction="row" spacing={1} alignItems="baseline" sx={{ mb: 1 }} flexWrap="wrap" useFlexGap>
        <Typography component="h2" sx={{ fontSize: '0.8125rem', fontWeight: 700, letterSpacing: '-0.01em' }}>
          Cryptographic Security Posture Management
        </Typography>
        <Typography sx={{ color: 'var(--rvq-text-secondary)', fontSize: '0.6875rem' }}>
          Community CBOM + SBOM — Enterprise Q/H/AI/I locked
        </Typography>
      </Stack>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: 'repeat(2, minmax(0, 1fr))',
            sm: 'repeat(3, minmax(0, 1fr))',
            lg: 'repeat(6, minmax(0, 1fr))',
          },
          gap: { xs: 1, md: 1.25 },
        }}
      >
        {CAPABILITIES.map((item, index) => (
          <Box
            key={item.label}
            component={motion.button}
            type="button"
            initial={reduce ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduce ? 0 : 0.2, delay: reduce ? 0 : index * dashboardDesign.motion.stagger }}
            onClick={() => onNavigate(item.path)}
            aria-label={`${item.label}: ${item.hint}. ${item.maturity}`}
            sx={{
              ...dashboardDesign.panel,
              display: 'flex',
              flexDirection: { xs: 'column', md: 'row' },
              alignItems: { xs: 'flex-start', md: 'center' },
              gap: 1,
              textAlign: 'left',
              minHeight: { xs: 52, md: 48 },
              px: 1.15,
              py: 0.85,
              cursor: 'pointer',
              font: 'inherit',
              transition: designSystem.motion.smooth,
              '&:focus-visible': {
                outline: `2px solid ${NEBULA.accent}`,
                outlineOffset: 2,
              },
              '&:hover': {
                borderColor: NEBULA.lineHi,
                boxShadow: 'none',
              },
            }}
          >
            <Box
              sx={{
                width: 28,
                height: 28,
                borderRadius: `${designSystem.radius.sm}px`,
                display: 'grid',
                placeItems: 'center',
                bgcolor: 'var(--rvq-surface-overlay)',
                color: NEBULA.muted,
                flexShrink: 0,
                '& svg': { fontSize: 18 },
              }}
            >
              {item.icon}
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: '0.8125rem', fontWeight: 700, lineHeight: 1.2 }}>{item.label}</Typography>
              <Typography sx={{ fontSize: '0.6875rem', color: 'var(--rvq-text-secondary)', mt: 0.25 }}>{item.hint}</Typography>
              <Typography sx={{ ...archifyChipTypographySx, fontSize: '0.6rem', color: 'var(--rvq-text-muted)', mt: 0.35 }}>
                {item.maturity}
              </Typography>
            </Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
};

export default CspmCapabilityStrip;
