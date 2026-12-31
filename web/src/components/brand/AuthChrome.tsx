import React from 'react';
import { Link } from 'react-router-dom';
import { Box, Button, Container, Stack } from '@mui/material';
import { ArrowBack } from '@mui/icons-material';
import NebulaBackdrop from './NebulaBackdrop';
import ArchifySurface from './ArchifySurface';
import BrandLogo from '../BrandLogo';
import SiteFooter from './SiteFooter';
import { useThemeMode } from '../../theme/ThemeContext';
import { NEBULA, archifyAuraLayersSx } from '../../theme/nebulaSurfaces';

type AuthChromeProps = {
  children: React.ReactNode;
  showLogo?: boolean;
  headerExtra?: React.ReactNode;
};

const AuthChrome: React.FC<AuthChromeProps> = ({
  children,
  showLogo = true,
  headerExtra,
}) => {
  const { mode } = useThemeMode();

  return (
    <Box
      sx={{
        minHeight: '100vh',
        bgcolor: NEBULA.ink,
        color: NEBULA.text,
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <NebulaBackdrop />
      <Box aria-hidden sx={archifyAuraLayersSx.radial} />
      <Box aria-hidden sx={archifyAuraLayersSx.grid} />
      <Box sx={{ position: 'relative', zIndex: 1, py: { xs: 4, md: 8 } }}>
        <Container maxWidth="sm">
          <Box sx={{ mb: 2 }}>
            <ArchifySurface placement="rail" variant="public" />
          </Box>
          {showLogo && (
            <Stack
              direction="row"
              spacing={1.5}
              alignItems="center"
              justifyContent="space-between"
              useFlexGap
              flexWrap="wrap"
              sx={{ mb: 3 }}
            >
              <BrandLogo dark={mode === 'dark'} />
              <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap">
                {headerExtra}
                <Button
                  component={Link}
                  to="/"
                  size="small"
                  startIcon={<ArrowBack />}
                  sx={{ color: NEBULA.muted, textTransform: 'none' }}
                >
                  Back to site
                </Button>
              </Stack>
            </Stack>
          )}
          {children}
        </Container>
      </Box>
      <SiteFooter />
    </Box>
  );
};

export default AuthChrome;
