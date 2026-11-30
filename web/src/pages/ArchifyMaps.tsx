import React from 'react';
import { Box, Button, Container, Stack, Typography } from '@mui/material';
import PublicShell from '../components/brand/PublicShell';
import ArchifySystemMaps from '../components/brand/ArchifySystemMaps';
import { ARCHIFY_DIAGRAMS_HUB } from '../data/archifyDiagrams';
import { useThemeMode } from '../theme/ThemeContext';
import {
  NEBULA,
  archifyAuraLayersSx,
  archifyEyebrowSx,
  archifyTitleSx,
  nebulaChipSx,
  nebulaPanelSx,
} from '../theme/nebulaSurfaces';

const ArchifyMaps: React.FC = () => {
  const { mode } = useThemeMode();

  return (
    <PublicShell>
      <Box sx={{ position: 'relative', overflow: 'hidden' }}>
        <Box aria-hidden sx={{ ...archifyAuraLayersSx.radial, opacity: mode === 'dark' ? 1 : 0.35 }} />
        <Box
          aria-hidden
          sx={{
            ...archifyAuraLayersSx.grid,
            opacity: mode === 'dark' ? 0.85 : 0.3,
            backgroundImage:
              mode === 'dark'
                ? archifyAuraLayersSx.grid.backgroundImage
                : 'linear-gradient(var(--rvq-border) 1px, transparent 1px), linear-gradient(90deg, var(--rvq-border) 1px, transparent 1px)',
          }}
        />
        <Container maxWidth="lg" sx={{ position: 'relative', zIndex: 1, py: { xs: 8, md: 12 }, scrollMarginTop: 96 }}>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1 }}>
            <Typography sx={archifyEyebrowSx}>Archify · product site</Typography>
            <Box sx={{ ...nebulaChipSx, color: NEBULA.muted }}>Reference diagrams · not live telemetry</Box>
          </Stack>
          <Typography
            component="h1"
            sx={{
              ...archifyTitleSx,
              fontSize: { xs: '2rem', md: '2.75rem' },
              mt: 1.25,
              mb: 2,
              maxWidth: 820,
            }}
          >
            System maps from archify/site/index.html
          </Typography>
          <Typography sx={{ color: NEBULA.muted, maxWidth: '62ch', mb: 3, lineHeight: 1.65 }}>
            These plates mirror the designed Archify maps. They explain the intended architecture and workflows; they do
            not report live scans, connectors, or customer events. Embeds use <code>?embed=1&motion=1&theme=dark</code>.
            Cards open <code>?present=1</code>. The canonical hub remains <code>archify/site/index.html#diagrams</code>.
          </Typography>
          <Box role="note" sx={{ ...nebulaPanelSx, p: 1.75, mb: 3, maxWidth: 720, color: NEBULA.muted }}>
            <Typography sx={{ fontSize: '0.8125rem', lineHeight: 1.6 }}>
              Numbers on these diagrams are illustrative or sample-labeled. Control mappings are not certifications, and
              planned stages are not production integrations.
            </Typography>
          </Box>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
            <Button
              href={ARCHIFY_DIAGRAMS_HUB}
              target="_blank"
              rel="noopener noreferrer"
              variant="contained"
              sx={{
                borderRadius: '10px',
                bgcolor: 'var(--rvq-text)',
                color: 'var(--rvq-canvas)',
                fontWeight: 600,
                textTransform: 'none',
                minHeight: 44,
                '&:hover': { bgcolor: 'var(--rvq-accent)', color: '#fff' },
                '&:focus-visible': { outline: '2px solid var(--rvq-accent)', outlineOffset: 2 },
              }}
            >
              Open Archify gallery
            </Button>
          </Stack>
          <ArchifySystemMaps />
        </Container>
      </Box>
    </PublicShell>
  );
};

export default ArchifyMaps;
