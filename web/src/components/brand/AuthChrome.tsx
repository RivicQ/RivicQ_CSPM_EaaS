import React from 'react';
import { Box, Container } from '@mui/material';
import NebulaBackdrop from './NebulaBackdrop';
import ArchifySurface from './ArchifySurface';
import BrandLogo from '../BrandLogo';
import CompanyFooter from './CompanyFooter';
import { useThemeMode } from '../../theme/ThemeContext';
import { archifyAuraLayersSx } from '../../theme/nebulaSurfaces';

const AuthChrome: React.FC<{ children: React.ReactNode; showLogo?: boolean }> = ({
  children,
  showLogo = true,
}) => {
  const { mode } = useThemeMode();
  const dark = mode === 'dark';

  return (
    <Box
      sx={{
        minHeight: '100vh',
        bgcolor: 'var(--rvq-canvas)',
        color: 'var(--rvq-text)',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <NebulaBackdrop />
      <Box
        aria-hidden
        sx={{
          ...archifyAuraLayersSx.radial,
          opacity: dark ? 1 : 0.35,
        }}
      />
      <Box
        aria-hidden
        sx={{
          ...archifyAuraLayersSx.grid,
          opacity: dark ? 0.85 : 0.3,
          backgroundImage: dark
            ? archifyAuraLayersSx.grid.backgroundImage
            : 'linear-gradient(var(--rvq-border) 1px, transparent 1px), linear-gradient(90deg, var(--rvq-border) 1px, transparent 1px)',
        }}
      />
      <Container maxWidth="sm" sx={{ position: 'relative', zIndex: 1, py: { xs: 4, md: 8 } }}>
        <Box sx={{ mb: 2 }}>
          <ArchifySurface placement="rail" variant="public" />
        </Box>
        {showLogo && (
          <Box sx={{ mb: 3 }}>
            <BrandLogo dark={dark} />
          </Box>
        )}
        {children}
      </Container>
      <Box sx={{ position: 'relative', zIndex: 1 }}>
        <CompanyFooter />
      </Box>
    </Box>
  );
};

export default AuthChrome;
