import React from 'react';
import {
  Box,
  Button,
  Chip,
  LinearProgress,
  Stack,
  Typography,
} from '@mui/material';
import {
  Pause,
  PlayArrow,
  Replay,
  SkipNext,
  SkipPrevious,
} from '@mui/icons-material';
import { useReducedMotion } from 'framer-motion';
import {
  STATUS_META,
  WALKTHROUGH_STAGES,
  type WalkthroughStage,
} from '../../data/websiteContent';
import { ARCHIFY_FONTS, NEBULA, archifyEyebrowSx } from '../../theme/nebulaSurfaces';
import { PRISM } from '../../theme/prism';

const AUTO_ADVANCE_MS = 6500;

const listSx = {
  display: 'grid',
  gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(3, minmax(0, 1fr))', md: '1fr' },
  gap: 1,
} as const;

const detailBlockSx = {
  border: '1px solid',
  borderColor: NEBULA.line,
  borderRadius: 2,
  bgcolor: NEBULA.ink,
  p: 2,
  minWidth: 0,
} as const;

const DetailBlock: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <Box sx={detailBlockSx}>
    <Typography
      component="h4"
      sx={{
        fontFamily: ARCHIFY_FONTS.mono,
        fontSize: '0.6875rem',
        fontWeight: 600,
        letterSpacing: '0.12em',
        textTransform: 'uppercase',
        color: NEBULA.faint,
        mb: 1,
      }}
    >
      {label}
    </Typography>
    {children}
  </Box>
);

const ListItems: React.FC<{ items: readonly string[] }> = ({ items }) => (
  <Stack component="ul" spacing={0.75} sx={{ m: 0, pl: 2.25 }}>
    {items.map((item) => (
      <Typography component="li" key={item} sx={{ color: NEBULA.muted, fontSize: '0.875rem', lineHeight: 1.55 }}>
        {item}
      </Typography>
    ))}
  </Stack>
);

const StagePanel: React.FC<{ stage: WalkthroughStage; index: number; total: number }> = ({ stage, index, total }) => {
  const meta = STATUS_META[stage.status];
  return (
    <Box
      role="tabpanel"
      id="walkthrough-panel"
      aria-labelledby={`walkthrough-tab-${stage.id}`}
      sx={{ minWidth: 0 }}
    >
      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 1.25 }}>
        <Typography sx={archifyEyebrowSx}>
          Stage {index + 1} of {total} · {stage.label}
        </Typography>
        <Chip size="small" label={meta.label} color={meta.chipColor} variant="outlined" />
      </Stack>
      <Typography
        component="h3"
        sx={{
          fontFamily: ARCHIFY_FONTS.title,
          fontSize: { xs: '1.35rem', md: '1.7rem' },
          fontWeight: 500,
          letterSpacing: '-0.025em',
          lineHeight: 1.2,
          color: NEBULA.text,
          mb: 1.25,
        }}
      >
        {stage.title}
      </Typography>
      <Typography sx={{ color: NEBULA.muted, lineHeight: 1.65, mb: 2.5, maxWidth: '72ch' }}>
        {stage.summary}
      </Typography>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
          gap: 1.5,
        }}
      >
        <DetailBlock label="Inputs">
          <ListItems items={stage.inputs} />
        </DetailBlock>
        <DetailBlock label="Processing">
          <ListItems items={stage.processing} />
        </DetailBlock>
        <DetailBlock label="RivicQ components">
          <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
            {stage.components.map((component) => (
              <Chip
                key={component}
                size="small"
                label={component}
                sx={{ bgcolor: NEBULA.raised, color: NEBULA.text, border: '1px solid', borderColor: NEBULA.line }}
              />
            ))}
          </Stack>
        </DetailBlock>
        <DetailBlock label="Output">
          <Typography sx={{ color: NEBULA.text, fontSize: '0.875rem', lineHeight: 1.6 }}>{stage.output}</Typography>
          <Typography sx={{ color: NEBULA.faint, fontSize: '0.75rem', mt: 1 }}>Next: {stage.next}</Typography>
        </DetailBlock>
        <Box sx={{ gridColumn: { xs: '1 / -1' } }}>
          <Box
            sx={{
              ...detailBlockSx,
              borderColor: NEBULA.lineHi,
              background: `linear-gradient(90deg, ${NEBULA.raised}, ${NEBULA.ink})`,
            }}
          >
            <Typography
              component="h4"
              sx={{
                fontFamily: ARCHIFY_FONTS.mono,
                fontSize: '0.6875rem',
                fontWeight: 600,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: NEBULA.accentSoft,
                mb: 0.75,
              }}
            >
              Current boundary
            </Typography>
            <Typography sx={{ color: NEBULA.muted, fontSize: '0.875rem', lineHeight: 1.6 }}>{stage.boundary}</Typography>
          </Box>
        </Box>
      </Box>
    </Box>
  );
};

const ProductWalkthrough: React.FC = () => {
  const reduceMotion = useReducedMotion();
  const [stageIndex, setStageIndex] = React.useState(0);
  const [playing, setPlaying] = React.useState(false);
  const total = WALKTHROUGH_STAGES.length;
  const stage = WALKTHROUGH_STAGES[stageIndex];

  React.useEffect(() => {
    if (!playing) return undefined;
    if (stageIndex >= total - 1) {
      setPlaying(false);
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setStageIndex((current) => Math.min(current + 1, total - 1));
    }, AUTO_ADVANCE_MS);
    return () => window.clearTimeout(timer);
  }, [playing, stageIndex, total]);

  const goTo = (index: number) => {
    setStageIndex(Math.max(0, Math.min(total - 1, index)));
  };

  const handleNext = () => {
    if (stageIndex >= total - 1) {
      setPlaying(false);
      return;
    }
    setStageIndex((current) => Math.min(current + 1, total - 1));
  };

  const handlePrev = () => {
    goTo(stageIndex - 1);
  };

  const handleReplay = () => {
    goTo(0);
    setPlaying(true);
  };

  return (
    <Box
      sx={{
        border: '1px solid',
        borderColor: NEBULA.line,
        borderRadius: 3,
        bgcolor: NEBULA.panel,
        p: { xs: 2, md: 3 },
        overflow: 'hidden',
      }}
    >
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        alignItems={{ sm: 'center' }}
        justifyContent="space-between"
        sx={{ mb: 2 }}
      >
        <Box>
          <Typography sx={archifyEyebrowSx}>Interactive walkthrough</Typography>
          <Typography component="h3" sx={{ fontFamily: ARCHIFY_FONTS.title, fontSize: { xs: '1.3rem', md: '1.55rem' }, fontWeight: 500, letterSpacing: '-0.02em', mt: 0.5 }}>
            Follow one authorized scan from target to evidence
          </Typography>
          <Typography sx={{ color: NEBULA.muted, fontSize: '0.875rem', mt: 0.5 }}>
            Explanatory product stages — not a live scan. Use the controls or select any stage.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
          <Button
            size="small"
            variant="outlined"
            startIcon={<SkipPrevious />}
            onClick={handlePrev}
            disabled={stageIndex === 0}
            aria-label="Previous stage"
            sx={{ color: NEBULA.text, borderColor: NEBULA.lineHi }}
          >
            Previous
          </Button>
          <Button
            size="small"
            variant="contained"
            startIcon={playing ? <Pause /> : <PlayArrow />}
            onClick={() => setPlaying((value) => !value)}
            disabled={!playing && stageIndex >= total - 1}
            aria-label={playing ? 'Pause walkthrough' : 'Play walkthrough'}
            sx={{ bgcolor: NEBULA.accent, color: PRISM.dark.text, '&:hover': { bgcolor: PRISM.brand.violet600 } }}
          >
            {playing ? 'Pause' : 'Play'}
          </Button>
          <Button
            size="small"
            variant="outlined"
            endIcon={<SkipNext />}
            onClick={handleNext}
            disabled={stageIndex >= total - 1}
            aria-label="Next stage"
            sx={{ color: NEBULA.text, borderColor: NEBULA.lineHi }}
          >
            Next
          </Button>
          <Button
            size="small"
            variant="text"
            startIcon={<Replay />}
            onClick={handleReplay}
            aria-label="Replay walkthrough"
            sx={{ color: NEBULA.muted }}
          >
            Replay
          </Button>
        </Stack>
      </Stack>

      <LinearProgress
        variant="determinate"
        value={((stageIndex + 1) / total) * 100}
        aria-label={`Walkthrough stage ${stageIndex + 1} of ${total}`}
        sx={{ height: 4, borderRadius: 999, bgcolor: NEBULA.raised, mb: 2.5, '& .MuiLinearProgress-bar': { bgcolor: NEBULA.accentSoft } }}
      />

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(200px, 250px) minmax(0, 1fr)' }, gap: { xs: 2, md: 3 } }}>
        <Box role="tablist" aria-label="Walkthrough stages" aria-orientation="vertical" sx={listSx}>
          {WALKTHROUGH_STAGES.map((item, index) => {
            const active = index === stageIndex;
            const itemMeta = STATUS_META[item.status];
            return (
              <Box
                key={item.id}
                component="button"
                type="button"
                role="tab"
                id={`walkthrough-tab-${item.id}`}
                aria-selected={active}
                aria-controls="walkthrough-panel"
                tabIndex={active ? 0 : -1}
                onClick={() => goTo(index)}
                onKeyDown={(event: React.KeyboardEvent) => {
                  if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
                    event.preventDefault();
                    const next = (index + 1) % total;
                    goTo(next);
                    document.getElementById(`walkthrough-tab-${WALKTHROUGH_STAGES[next].id}`)?.focus();
                  }
                  if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
                    event.preventDefault();
                    const prev = (index - 1 + total) % total;
                    goTo(prev);
                    document.getElementById(`walkthrough-tab-${WALKTHROUGH_STAGES[prev].id}`)?.focus();
                  }
                }}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.25,
                  width: '100%',
                  textAlign: 'left',
                  px: 1.25,
                  py: 1.1,
                  borderRadius: 2,
                  border: '1px solid',
                  borderColor: active ? NEBULA.accentSoft : NEBULA.line,
                  bgcolor: active ? NEBULA.raised : 'transparent',
                  color: NEBULA.text,
                  cursor: 'pointer',
                  transition: reduceMotion ? 'none' : `border-color ${PRISM.motion.base}, background-color ${PRISM.motion.base}`,
                  '&:hover': { borderColor: NEBULA.accentSoft, bgcolor: NEBULA.raised },
                  '&:focus-visible': { outline: `2px solid ${NEBULA.accentSoft}`, outlineOffset: 2 },
                }}
              >
                <Box
                  component="span"
                  aria-hidden="true"
                  sx={{
                    width: 24,
                    height: 24,
                    borderRadius: '50%',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                    fontFamily: ARCHIFY_FONTS.mono,
                    fontSize: '0.6875rem',
                    fontWeight: 600,
                    bgcolor: active ? NEBULA.accent : NEBULA.ink,
                    color: active ? PRISM.dark.text : NEBULA.muted,
                    border: '1px solid',
                    borderColor: active ? NEBULA.accent : NEBULA.line,
                  }}
                >
                  {index + 1}
                </Box>
                <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
                  <Box component="span" sx={{ display: 'block', fontWeight: 600, fontSize: '0.875rem' }}>
                    {item.label}
                  </Box>
                  <Box component="span" sx={{ display: 'block', color: NEBULA.faint, fontSize: '0.6875rem', mt: 0.25 }}>
                    {itemMeta.label}
                  </Box>
                </Box>
              </Box>
            );
          })}
        </Box>

        <Box sx={{ minWidth: 0 }}>
          <StagePanel stage={stage} index={stageIndex} total={total} />
        </Box>
      </Box>
    </Box>
  );
};

export default ProductWalkthrough;
