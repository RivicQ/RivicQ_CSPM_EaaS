import React from 'react';
import { Box, Typography } from '@mui/material';
import SeverityBadge from './SeverityBadge';
import dashboardDesign from '../../theme/dashboardDesign';
import { tokens } from '../../theme/tokens';

type Finding = {
  id: string;
  title: string;
  severity: string;
  resource?: string;
  framework?: string;
};

type TopFindingsListProps = {
  findings: Finding[];
  maxItems?: number;
  onSelect?: (id: string) => void;
};

const TopFindingsList: React.FC<TopFindingsListProps> = ({ findings, maxItems = 5, onSelect }) => (
  <Box>
    {findings.length === 0 && (
      <Typography sx={{ fontSize: '0.8125rem', color: 'var(--rvq-text-secondary)', py: 1 }}>
        No open findings from the current scan data.
      </Typography>
    )}
    {findings.slice(0, maxItems).map((f, i) => (
      <Box
        key={f.id}
        component={onSelect ? 'button' : 'div'}
        type={onSelect ? 'button' : undefined}
        onClick={onSelect ? () => onSelect(f.id) : undefined}
        aria-label={onSelect ? `Inspect finding ${f.id}: ${f.title}` : undefined}
        sx={{
          width: '100%',
          font: 'inherit',
          color: 'var(--rvq-text)',
          textAlign: 'left',
          border: 0,
          cursor: onSelect ? 'pointer' : 'default',
          display: 'flex',
          gap: 1.5,
          py: 1.5,
          px: 0.5,
          borderRadius: `${dashboardDesign.radius.sm}px`,
          transition: dashboardDesign.motion.transition,
          '&:focus-visible': { outline: '2px solid var(--rvq-accent)', outlineOffset: -2 },
          '&:hover': { bgcolor: 'action.hover' },
          ...(i < findings.length - 1 && { borderBottom: 1, borderColor: 'var(--rvq-border)' }),
        }}
      >
        <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: 'text.disabled', minWidth: 20, pt: 0.25 }}>
          {String(i + 1).padStart(2, '0')}
        </Typography>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontSize: '0.8125rem', fontWeight: 600, lineHeight: 1.45, mb: 0.75 }}>
            {f.title}
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            <SeverityBadge severity={f.severity} compact />
            {f.resource && (
              <Typography sx={{ fontSize: '0.6875rem', color: 'text.secondary' }}>{f.resource}</Typography>
            )}
            {f.framework && (
              <Typography sx={{ fontSize: '0.6875rem', color: 'primary.main', fontWeight: 600, fontFamily: /^CVE-/.test(f.framework) ? tokens.typography.mono : undefined }}>{f.framework}</Typography>
            )}
          </Box>
        </Box>
      </Box>
    ))}
  </Box>
);

export default TopFindingsList;
