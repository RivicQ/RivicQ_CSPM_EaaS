import React from 'react';
import { Box, Grid, Typography } from '@mui/material';
import dashboardDesign from '../../theme/dashboardDesign';
import { metricValueSx } from '../../theme/designSystem';

type Framework = { id: string; name: string; score: number; assessed?: number; passed?: number; failed?: number };

type ComplianceScoreGridProps = {
  frameworks: Framework[];
  onSelect?: (id: string) => void;
};

const scoreColor = (score: number) => {
  if (score >= 80) return dashboardDesign.severity.low;
  if (score >= 60) return dashboardDesign.severity.high;
  return dashboardDesign.severity.critical;
};

const ComplianceScoreGrid: React.FC<ComplianceScoreGridProps> = ({ frameworks, onSelect }) => (
  <Grid container spacing={1.5}>
    {frameworks.length === 0 && (
      <Grid item xs={12}>
        <Typography sx={{ fontSize: '0.8125rem', color: 'var(--rvq-text-secondary)' }}>
          No compliance framework scores from the current API data.
        </Typography>
      </Grid>
    )}
    {frameworks.map((fw) => {
      const color = scoreColor(fw.score);
      return (
        <Grid item xs={6} sm={4} md={3} key={fw.id}>
          <Box
            role={onSelect ? 'button' : undefined}
            tabIndex={onSelect ? 0 : undefined}
            aria-label={onSelect ? `Inspect ${fw.name}: ${fw.score}%` : undefined}
            onClick={() => onSelect?.(fw.id)}
            onKeyDown={onSelect ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(fw.id); } } : undefined}
            sx={{
              ...dashboardDesign.panel,
              p: 1.75,
              cursor: onSelect ? 'pointer' : 'default',
              position: 'relative',
              overflow: 'hidden',
              transition: dashboardDesign.motion.transition,
              '&:focus-visible': { outline: '2px solid var(--rvq-accent)', outlineOffset: 2 },
              '&:hover': { borderColor: 'var(--rvq-border-strong)', transform: 'none' },
              '&::before': {
                content: '""',
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: 2,
                bgcolor: color,
              },
            }}
          >
            <Typography sx={{ fontSize: '0.6875rem', fontWeight: 600, color: 'var(--rvq-text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              {fw.name}
            </Typography>
            <Typography sx={{ ...metricValueSx, fontSize: '1.5rem', color, mt: 0.5 }}>{fw.score}%</Typography>
            {fw.assessed != null && (
              <Typography sx={{ fontSize: '0.62rem', color: 'var(--rvq-text-secondary)', mt: 0.35 }}>
                {fw.passed ?? 0}/{fw.assessed} passed{fw.failed ? ` · ${fw.failed} failed` : ''}
              </Typography>
            )}
            <Box sx={{ mt: 1.25, height: 4, borderRadius: 2, bgcolor: 'var(--rvq-surface-overlay)', overflow: 'hidden' }}>
              <Box sx={{ width: `${fw.score}%`, height: '100%', bgcolor: color, borderRadius: 2 }} />
            </Box>
          </Box>
        </Grid>
      );
    })}
  </Grid>
);

export default ComplianceScoreGrid;
