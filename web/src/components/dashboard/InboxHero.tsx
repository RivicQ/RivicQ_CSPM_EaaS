import React from 'react';
import { Box, Button, Chip, Stack, Typography } from '@mui/material';
import { ArrowForward } from '@mui/icons-material';
import { motion, useReducedMotion } from 'framer-motion';
import dashboardDesign from '../../theme/dashboardDesign';
import { archifyEyebrowSx, archifyTitleSx } from '../../theme/nebulaSurfaces';
import { tokens } from '../../theme/tokens';

type QueueItem = {
  id: string;
  title: string;
  severity: string;
  resource?: string;
};

type InboxHeroProps = {
  eyebrow: string;
  title: string;
  subtitle: string;
  openCount: number;
  criticalCount: number;
  posture: number;
  items: QueueItem[];
  onOpenQueue?: () => void;
  onSelectItem?: (id: string) => void;
  action?: React.ReactNode;
  meta?: React.ReactNode;
};

const InboxHero: React.FC<InboxHeroProps> = ({
  eyebrow,
  title,
  subtitle,
  openCount,
  criticalCount,
  posture,
  items,
  onOpenQueue,
  onSelectItem,
  action,
  meta,
}) => {
  const reduce = useReducedMotion();
  return (
    <Box
      component={motion.div}
      initial={reduce ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduce ? 0 : 0.24 }}
      sx={{
        ...dashboardDesign.panel,
        mb: dashboardDesign.layout.sectionGap,
        overflow: 'hidden',
      }}
    >
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 320px' },
        }}
      >
        <Box sx={{ p: { xs: 2, md: 2.5 }, borderRight: { lg: '1px solid' }, borderColor: { lg: 'divider' } }}>
          <Typography sx={archifyEyebrowSx}>{eyebrow}</Typography>
          <Typography
            component="h1"
            sx={{ ...archifyTitleSx, fontSize: { xs: '1.35rem', md: '1.7rem' }, mt: 0.5 }}
          >
            {title}
          </Typography>
          <Typography sx={{ color: 'var(--rvq-text-secondary)', mt: 1, maxWidth: 640 }}>{subtitle}</Typography>
          <Stack direction="row" spacing={1} sx={{ mt: 2 }} flexWrap="wrap" useFlexGap>
            <Chip size="small" label={`${openCount} open`} color="primary" variant="outlined" sx={dashboardDesign.chip} />
            <Chip size="small" label={`${criticalCount} critical`} color={criticalCount > 0 ? 'error' : 'default'} sx={dashboardDesign.chip} />
            <Chip size="small" label={`Posture ${posture}`} sx={dashboardDesign.chip} />
          </Stack>
          {meta && <Box sx={{ mt: 1.5 }}>{meta}</Box>}
          {action && <Box sx={{ mt: 2 }}>{action}</Box>}
        </Box>
        <Box sx={{ bgcolor: 'var(--rvq-surface-raised)' }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 2, py: 1.25, borderBottom: '1px solid', borderColor: 'var(--rvq-border)' }}>
            <Typography component="h2" sx={{ fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', fontWeight: 700 }}>
              Today’s queue
            </Typography>
            <Button size="small" endIcon={<ArrowForward sx={{ fontSize: 14 }} />} onClick={onOpenQueue}>
              All findings
            </Button>
          </Stack>
          {items.length === 0 ? (
            <Typography sx={{ px: 2, py: 2, fontSize: 13, color: 'var(--rvq-text-secondary)' }}>
              No open findings in this workspace.
            </Typography>
          ) : items.map((item) => {
            const interactive = Boolean(onSelectItem);
            return (
              <Box
                key={item.id}
                component={interactive ? 'button' : 'div'}
                type={interactive ? 'button' : undefined}
                onClick={interactive ? () => onSelectItem?.(item.id) : undefined}
                aria-label={interactive ? `Open finding ${item.id}: ${item.title}` : undefined}
                sx={{
                  display: 'block',
                  width: '100%',
                  textAlign: 'left',
                  font: 'inherit',
                  color: 'inherit',
                  px: 2,
                  py: 1.15,
                  border: 0,
                  borderBottom: '1px solid var(--rvq-border)',
                  cursor: interactive ? 'pointer' : 'default',
                  '&:focus-visible': { outline: '2px solid var(--rvq-accent)', outlineOffset: -2 },
                  '&:hover': interactive ? { bgcolor: 'var(--rvq-surface-overlay)' } : undefined,
                }}
              >
                <Stack direction="row" justifyContent="space-between" spacing={1}>
                  <Typography sx={{ fontSize: 13, fontWeight: 600, minWidth: 0 }} noWrap>{item.title}</Typography>
                  <Typography sx={{ fontSize: 11, fontWeight: 700, color: 'var(--rvq-text-secondary)', flexShrink: 0 }}>
                    {item.severity}
                  </Typography>
                </Stack>
                {item.resource && (
                  <Typography sx={{ fontFamily: tokens.typography.mono, fontSize: 11, color: 'var(--rvq-text-secondary)' }}>
                    {item.resource}
                  </Typography>
                )}
              </Box>
            );
          })}
        </Box>
      </Box>
    </Box>
  );
};

export default InboxHero;
