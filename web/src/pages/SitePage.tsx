import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, Container, Grid, Stack, Typography } from '@mui/material';
import PublicShell from '../components/brand/PublicShell';
import PublicEngineNotice from '../components/brand/PublicEngineNotice';
import ArchifyWorkflowEmbed from '../components/brand/ArchifyWorkflowEmbed';
import { type ArchifyDiagramId } from '../data/archifyDiagrams';
import { PUBLIC_STATUS_NEXT_MOVE } from '../data/publicInfrastructure';
import { websiteCtaSx, websiteOutlineCtaSx } from '../theme/websiteChrome';
import { useThemeMode } from '../theme/ThemeContext';
import {
  ARCHIFY_FONTS,
  NEBULA,
  archifyAuraLayersSx,
  archifyEyebrowSx,
  archifyTitleSx,
  nebulaPanelSx,
} from '../theme/nebulaSurfaces';

export type SiteBlock = { title: string; body: string };

const noticeSx = {
  ...nebulaPanelSx,
  p: 1.75,
  mb: 4,
  color: NEBULA.muted,
  fontSize: '0.9375rem',
  lineHeight: 1.65,
};

const statusSx = {
  ...nebulaPanelSx,
  p: 1.5,
  mb: 4,
  borderColor: NEBULA.lineHi,
} as const;

export const siteCardSx = {
  ...nebulaPanelSx,
  p: 2.5,
  height: '100%',
  minHeight: { xs: 0, sm: 168 },
  display: 'flex',
  flexDirection: 'column' as const,
  transition: 'border-color 0.18s ease',
  '&:hover': { borderColor: 'var(--rvq-border-strong)' },
};

const SitePage: React.FC<{
  eyebrow: string;
  title: string;
  lede: string;
  blocks?: SiteBlock[];
  sectionEyebrow?: string;
  sectionTitle?: string;
  primary?: { label: string; to: string };
  secondary?: { label: string; to: string };
  notice?: string;
  engineNotice?: 'scan' | 'ibm';
  diagramId?: ArchifyDiagramId | null;
  diagramKicker?: string;
  diagramTitle?: string;
  maxWidth?: 'md' | 'lg';
  children?: React.ReactNode;
}> = ({
  eyebrow,
  title,
  lede,
  blocks = [],
  sectionEyebrow = 'On this page',
  sectionTitle,
  primary,
  secondary,
  notice,
  engineNotice,
  diagramId = 'findingDevsecops',
  diagramKicker,
  diagramTitle,
  maxWidth = 'lg',
  children,
}) => {
  const navigate = useNavigate();
  const { mode } = useThemeMode();
  const go = (to: string) => {
    if (to.startsWith('mailto:') || to.startsWith('http') || to.includes('.html')) {
      window.location.assign(to);
      return;
    }
    navigate(to);
  };

  return (
    <PublicShell>
      <Box sx={{ position: 'relative', overflow: 'hidden' }}>
        <Box aria-hidden sx={archifyAuraLayersSx.radial} />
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
        <Container maxWidth={maxWidth} sx={{ position: 'relative', zIndex: 1, py: { xs: 8, md: 12 }, scrollMarginTop: 96 }}>
          <Typography sx={archifyEyebrowSx}>{eyebrow}</Typography>
          <Typography
            component="h1"
            sx={{
              ...archifyTitleSx,
              fontSize: { xs: '2rem', md: '2.75rem' },
              mt: 1.25,
              mb: 2,
              maxWidth: 820,
              textWrap: 'balance',
            }}
          >
            {title}
          </Typography>
          <Typography
            sx={{
              color: 'var(--rvq-text-secondary)',
              fontSize: { xs: '1rem', md: '1.0625rem' },
              lineHeight: 1.65,
              mb: 3,
              maxWidth: '62ch',
            }}
          >
            {lede}
          </Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 4 }}>
            {primary && (
              <Button
                variant="contained"
                size="large"
                onClick={() => go(primary.to)}
                sx={{
                  ...websiteCtaSx,
                  borderRadius: '10px',
                  bgcolor: 'var(--rvq-accent) !important',
                  color: 'var(--rvq-text) !important',
                  fontWeight: 600,
                  textTransform: 'none',
                  minHeight: 44,
                  '&:hover': { bgcolor: 'var(--rvq-accent) !important', color: 'var(--rvq-text) !important' },
                }}
              >
                {primary.label}
              </Button>
            )}
            {secondary && (
              <Button
                variant="outlined"
                size="large"
                onClick={() => go(secondary.to)}
                sx={{
                  ...websiteOutlineCtaSx(),
                  borderRadius: '10px',
                  borderColor: NEBULA.lineHi,
                  color: NEBULA.text,
                  textTransform: 'none',
                  minHeight: 44,
                  bgcolor: 'var(--rvq-surface)',
                  '&:hover': { borderColor: 'var(--rvq-border-strong)', bgcolor: 'var(--rvq-surface-raised)' },
                }}
              >
                {secondary.label}
              </Button>
            )}
          </Stack>
          <Box sx={statusSx} aria-label="Current status and next move">
            <Typography sx={{ ...archifyEyebrowSx, mb: 0.5 }}>Current status / next move</Typography>
            <Typography sx={{ color: NEBULA.muted, fontSize: '0.9375rem', lineHeight: 1.65 }}>
              {PUBLIC_STATUS_NEXT_MOVE}
            </Typography>
          </Box>
          {notice && <Box sx={noticeSx}>{notice}</Box>}
          {engineNotice && <PublicEngineNotice variant={engineNotice} />}
          {blocks.length > 0 && (
            <Box sx={{ mt: 1, mb: children ? 3 : 0 }}>
              <Typography sx={{ ...archifyEyebrowSx, mb: 1 }}>{sectionEyebrow}</Typography>
              {sectionTitle && (
                <Typography
                  sx={{
                    fontFamily: ARCHIFY_FONTS.title,
                    fontWeight: 500,
                    fontSize: { xs: '1.35rem', md: '1.6rem' },
                    letterSpacing: '-0.03em',
                    mb: 2.25,
                    maxWidth: 560,
                    lineHeight: 1.25,
                  }}
                >
                  {sectionTitle}
                </Typography>
              )}
              <Grid container spacing={1.5} alignItems="stretch">
                {blocks.map((b, i) => (
                  <Grid item xs={12} sm={6} key={b.title}>
                    <Box sx={siteCardSx}>
                      <Typography
                        sx={{
                          fontFamily: ARCHIFY_FONTS.mono,
                          fontSize: '0.6875rem',
                          fontWeight: 600,
                          color: NEBULA.accentSoft,
                          letterSpacing: '0.04em',
                          mb: 1,
                        }}
                      >
                        {String(i + 1).padStart(2, '0')}
                      </Typography>
                      <Typography sx={{ fontFamily: ARCHIFY_FONTS.title, fontWeight: 600, letterSpacing: '-0.02em', mb: 0.75 }}>
                        {b.title}
                      </Typography>
                      <Typography variant="body2" sx={{ color: 'var(--rvq-text-secondary)', lineHeight: 1.6, flex: 1 }}>
                        {b.body}
                      </Typography>
                    </Box>
                  </Grid>
                ))}
              </Grid>
            </Box>
          )}
          {children}
          {diagramId && <ArchifyWorkflowEmbed diagramId={diagramId} kicker={diagramKicker} title={diagramTitle} />}
        </Container>
      </Box>
    </PublicShell>
  );
};

export default SitePage;
