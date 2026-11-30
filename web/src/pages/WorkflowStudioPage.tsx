import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, Container, Stack, Typography } from '@mui/material';
import PublicShell from '../components/brand/PublicShell';
import WorkflowStudio from '../components/workflow/WorkflowStudio';
import { PUBLIC_STATUS_NEXT_MOVE } from '../data/publicInfrastructure';
import { useThemeMode } from '../theme/ThemeContext';
import { websiteCtaSx, websiteOutlineCtaSx } from '../theme/websiteChrome';
import {
  NEBULA,
  archifyAuraLayersSx,
  archifyEyebrowSx,
  archifyTitleSx,
  nebulaChipSx,
  nebulaPanelSx,
} from '../theme/nebulaSurfaces';

const WorkflowStudioPage: React.FC = () => {
  const navigate = useNavigate();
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
          <Typography sx={archifyEyebrowSx}>Workflows</Typography>
          <Typography
            component="h1"
            sx={{ ...archifyTitleSx, fontSize: { xs: '2rem', md: '2.75rem' }, mt: 1.25, mb: 2, maxWidth: 820 }}
          >
            Security workflows, stage by stage
          </Typography>
          <Typography sx={{ color: 'var(--rvq-text-secondary)', maxWidth: '62ch', mb: 3, lineHeight: 1.65 }}>
            Trace the DevSecOps lifecycle and ten adjacent workflows from inputs to evidence. These animations explain the
            designed path; they do not report live telemetry.
          </Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 3 }}>
            <Button variant="contained" size="large" onClick={() => navigate('/workflow-studio')} sx={websiteCtaSx}>
              Open the console studio
            </Button>
            <Button
              variant="outlined"
              size="large"
              onClick={() => navigate('/maps')}
              sx={{ ...websiteOutlineCtaSx(), minHeight: 42 }}
            >
              View Archify maps
            </Button>
          </Stack>
          <Box sx={{ ...nebulaPanelSx, p: 1.75, mb: 2 }} aria-label="Current status and next move">
            <Typography sx={{ ...archifyEyebrowSx, mb: 0.5 }}>Current status / next move</Typography>
            <Typography sx={{ color: 'var(--rvq-text-secondary)', fontSize: '0.875rem', lineHeight: 1.65 }}>
              {PUBLIC_STATUS_NEXT_MOVE}
            </Typography>
          </Box>
          <Box sx={{ ...nebulaPanelSx, p: 1.75, mb: 4, color: NEBULA.muted }}>
            <Typography sx={{ fontSize: '0.875rem', lineHeight: 1.6 }}>
              Maturity labels distinguish implemented behavior from integration dependencies. No stage below claims a
              production connector, certification, or live customer event.
            </Typography>
            <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 1.25 }}>
              <Box sx={nebulaChipSx}>Simulated · explanatory model</Box>
              <Box sx={nebulaChipSx}>Static alternative available</Box>
              <Box sx={nebulaChipSx}>Integration pending</Box>
            </Stack>
          </Box>
          <WorkflowStudio />
        </Container>
      </Box>
    </PublicShell>
  );
};

export default WorkflowStudioPage;
