import React from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { motion, useReducedMotion } from 'framer-motion';
import dashboardDesign from '../../theme/dashboardDesign';
import { panelTitleSx } from '../../theme/designSystem';

type DashboardPanelProps = {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  noPadding?: boolean;
  height?: number | string;
  delay?: number;
};

const DashboardPanel: React.FC<DashboardPanelProps> = ({
  title,
  subtitle,
  action,
  children,
  noPadding = false,
  height,
  delay = 0,
}) => {
  const reduce = useReducedMotion();
  return (
    <Box
      component={motion.div}
      initial={reduce ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduce ? 0 : 0.2, delay: reduce ? 0 : delay * dashboardDesign.motion.stagger, ease: [0.4, 0, 0.2, 1] }}
      sx={{
        ...dashboardDesign.panel,
        height: height ?? 'auto',
        minWidth: 0,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        transition: dashboardDesign.motion.transition,
      }}
    >
      <Box
        sx={{
          px: { xs: 1.25, md: 1.5 },
          py: { xs: 1, md: 1.15 },
          display: 'flex',
          flexDirection: { xs: action ? 'column' : 'row', sm: 'row' },
          alignItems: { xs: 'flex-start', sm: 'flex-start' },
          justifyContent: 'space-between',
          gap: { xs: 1, sm: 2 },
          flexShrink: 0,
        }}
      >
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography component="h2" variant="subtitle1" sx={{ ...panelTitleSx, fontSize: { xs: '0.875rem', md: '0.9375rem' } }}>
            {title}
          </Typography>
          {subtitle && (
            <Typography
              sx={{
                color: 'var(--rvq-text-secondary)',
                fontSize: { xs: '0.6875rem', md: '0.75rem' },
                mt: 0.25,
                lineHeight: 1.5,
              }}
            >
              {subtitle}
            </Typography>
          )}
        </Box>
        {action && (
          <Stack
            direction="row"
            spacing={0.75}
            alignItems="center"
            flexWrap="wrap"
            useFlexGap
            sx={{ flexShrink: 0, alignSelf: { xs: 'flex-start', sm: 'center' } }}
          >
            {action}
          </Stack>
        )}
      </Box>
      <Box
        sx={{
          flexGrow: 1,
          minWidth: 0,
          p: noPadding ? 0 : { xs: 1.25, md: 1.5 },
          pt: noPadding ? 0 : 0,
          borderTop: 1,
          borderColor: 'var(--rvq-border)',
          overflow: 'hidden',
        }}
      >
        {children}
      </Box>
    </Box>
  );
};

export default DashboardPanel;
