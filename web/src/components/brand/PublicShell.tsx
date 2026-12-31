import React from 'react';
import { Box } from '@mui/material';
import ArchifySurface from './ArchifySurface';
import SiteHeader from './SiteHeader';
import SiteFooter from './SiteFooter';

const PublicShell: React.FC<{ children: React.ReactNode; nebula?: boolean }> = ({ children, nebula = true }) => (
  <Box sx={{ minHeight: '100vh', bgcolor: 'background.default', color: 'text.primary', position: 'relative', isolation: 'isolate' }}>
    {nebula && <ArchifySurface placement="backdrop" variant="public" />}
    <SiteHeader />
    <Box component="main" sx={{ position: 'relative', zIndex: 1 }}>{children}</Box>
    <SiteFooter />
  </Box>
);

export default PublicShell;
