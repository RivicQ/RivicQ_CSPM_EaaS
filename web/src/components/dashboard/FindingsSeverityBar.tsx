import React from 'react';
import { Box, Stack, Typography } from '@mui/material';
import dashboardDesign from '../../theme/dashboardDesign';
import { metricValueSx } from '../../theme/designSystem';

type FindingsCounts = {
  critical: number;
  high: number;
  medium: number;
  low: number;
};

type FindingsSeverityBarProps = {
  findings: FindingsCounts;
  onSelect?: (severity: keyof FindingsCounts) => void;
};

const FindingsSeverityBar: React.FC<FindingsSeverityBarProps> = ({ findings, onSelect }) => {
  const total = findings.critical + findings.high + findings.medium + findings.low || 1;

  const segments = [
    { key: 'Critical', sev: 'critical' as const, value: findings.critical, color: dashboardDesign.severity.palette[3] },
    { key: 'High', sev: 'high' as const, value: findings.high, color: dashboardDesign.severity.palette[2] },
    { key: 'Medium', sev: 'medium' as const, value: findings.medium, color: dashboardDesign.severity.palette[1] },
    { key: 'Low', sev: 'low' as const, value: findings.low, color: dashboardDesign.severity.palette[0] },
  ];

  const hasFindings = segments.some((s) => s.value > 0);

  return (
    <Box>
      {!hasFindings ? (
        <Typography sx={{ fontSize: '0.8125rem', color: 'var(--rvq-text-secondary)', py: 1 }}>
          No findings by severity in the current scan data.
        </Typography>
      ) : (
        <>
          <Box sx={{ display: 'flex', height: 12, borderRadius: 99, overflow: 'hidden', mb: 2, bgcolor: 'var(--rvq-surface-overlay)' }}>
            {segments.map((s) => (
              s.value > 0 && (
                <Box
                  key={s.key}
                  component={onSelect ? 'button' : 'div'}
                  type={onSelect ? 'button' : undefined}
                  onClick={onSelect ? () => onSelect(s.sev) : undefined}
                  aria-label={onSelect ? `${s.key}: ${s.value} findings` : undefined}
                  sx={{
                    width: `${(s.value / total) * 100}%`,
                    border: 0,
                    p: 0,
                    bgcolor: s.color,
                    transition: 'width 0.5s ease',
                    minWidth: s.value > 0 ? 4 : 0,
                    cursor: onSelect ? 'pointer' : 'default',
                    '&:focus-visible': { outline: '2px solid var(--rvq-accent)', outlineOffset: 2 },
                  }}
                />
              )
            ))}
          </Box>
          <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
            {segments.map((s) => (
              <Stack
                key={s.key}
                component={onSelect ? 'button' : 'div'}
                type={onSelect ? 'button' : undefined}
                onClick={onSelect ? () => onSelect(s.sev) : undefined}
                aria-label={onSelect ? `${s.key}: ${s.value} findings` : undefined}
                direction="row"
                spacing={1}
                alignItems="center"
                sx={{
                  border: 0,
                  p: 0,
                  background: 'none',
                  font: 'inherit',
                  color: 'var(--rvq-text)',
                  cursor: onSelect ? 'pointer' : 'default',
                  '&:focus-visible': { outline: '2px solid var(--rvq-accent)', outlineOffset: 2 },
                }}
              >
                <Box sx={{ width: 10, height: 10, borderRadius: 0.75, bgcolor: s.color }} />
                <Typography sx={{ fontSize: '0.75rem', color: 'var(--rvq-text-secondary)', fontWeight: 500 }}>{s.key}</Typography>
                <Typography sx={{ ...metricValueSx, fontSize: '0.875rem', color: s.color }}>{s.value}</Typography>
              </Stack>
            ))}
          </Stack>
        </>
      )}
    </Box>
  );
};

export default FindingsSeverityBar;
