import React from 'react';
import { Box, Stack, Typography } from '@mui/material';
import PageFrame from '../components/PageFrame';
import WorkflowStudio from '../components/workflow/WorkflowStudio';
import { NEBULA, nebulaChipSx, nebulaPanelSx } from '../theme/nebulaSurfaces';

const WorkflowStudioConsole: React.FC = () => (
  <PageFrame
    eyebrow="Workflows"
    title="Workflow studio"
    subtitle="Animated, data-driven stage maps with controls and static alternatives. SIMULATED means the stage model is explanatory, not a live backend event."
    badge="ARCHIFY PARITY"
  >
    <Box role="note" sx={{ ...nebulaPanelSx, p: 1.75, mb: 2 }}>
      <Typography sx={{ color: NEBULA.text, fontSize: '0.875rem', lineHeight: 1.6 }}>
        Use the workflow selector to move between DevSecOps, CBOM, PQC, cloud posture, AI, HSM, wireless, EaaS,
        remediation, and incident response paths.
      </Typography>
      <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 1.25 }}>
        <Box sx={nebulaChipSx}>SIMULATED · explanatory only</Box>
        <Box sx={nebulaChipSx}>Static alternative available</Box>
        <Box sx={nebulaChipSx}>Integration pending</Box>
      </Stack>
    </Box>
    <WorkflowStudio compact />
  </PageFrame>
);

export default WorkflowStudioConsole;
