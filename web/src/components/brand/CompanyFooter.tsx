import React from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Button, Container, Divider, Stack, Typography } from '@mui/material';
import BrandLogo from '../BrandLogo';
import TrademarkNotice from '../TrademarkNotice';
import { useThemeMode } from '../../theme/ThemeContext';

const CompanyFooter: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { mode } = useThemeMode();
  const dark = mode === 'dark';

  return (
    <Box
      component="footer"
      sx={{
        position: 'relative',
        zIndex: 2,
        mt: compact ? 4 : 0,
        py: compact ? 2.5 : 3,
        borderTop: '1px solid var(--rvq-border)',
        bgcolor: 'var(--rvq-canvas)',
        color: 'var(--rvq-text)',
      }}
    >
      <Container maxWidth={compact ? false : 'lg'}>
        <Stack spacing={compact ? 1 : 1.5}>
          <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
            <BrandLogo compact dark={dark} />
            <Divider orientation="vertical" flexItem sx={{ borderColor: 'var(--rvq-border)', display: { xs: 'none', sm: 'block' } }} />
            <Typography variant="body2" sx={{ color: 'var(--rvq-text-secondary)' }}>
              © 2026 RivicQ GmbH i.G. · hello@rivicq.com
            </Typography>
          </Stack>
          {!compact && (
            <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
              <Button size="small" component={RouterLink} to="/contact">Contact</Button>
              <Button size="small" component={RouterLink} to="/pricing">Pricing</Button>
              <Button size="small" component={RouterLink} to="/demo">Interactive demo</Button>
              <Button size="small" component={RouterLink} to="/workflows">Workflow demo</Button>
              <Button size="small" component={RouterLink} to="/maps">System maps</Button>
              <Button size="small" component={RouterLink} to="/dashboard">Console</Button>
              <Button
                size="small"
                href="https://github.com/RivicQ/RivicQ_CSPM_EaaS"
                target="_blank"
                rel="noopener noreferrer"
              >
                Open Source
              </Button>
            </Stack>
          )}
          <TrademarkNotice compact={compact} sx={{ color: 'var(--rvq-text-muted)', maxWidth: 'none' }} />
        </Stack>
      </Container>
    </Box>
  );
};

export default CompanyFooter;
