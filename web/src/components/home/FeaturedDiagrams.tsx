import React from 'react';
import { Box, Button, Chip, Stack, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import {
  ARCHIFY_DIAGRAMS,
  ARCHIFY_DIAGRAMS_HUB,
  ARCHIFY_SITE,
  archifyDiagram,
  archifyDiagramHref,
  type ArchifyDiagramId,
} from '../../data/archifyDiagrams';
import { ARCHIFY_FONTS, NEBULA, archifyEyebrowSx } from '../../theme/nebulaSurfaces';

type FeaturedDiagramsProps = {
  diagramIds: readonly ArchifyDiagramId[];
};

const FeaturedDiagrams: React.FC<FeaturedDiagramsProps> = ({ diagramIds }) => {
  const selected = diagramIds.map((id) => archifyDiagram(id));
  const categories = Array.from(
    ARCHIFY_DIAGRAMS.reduce((map, diagram) => {
      map.set(diagram.kind, (map.get(diagram.kind) || 0) + 1);
      return map;
    }, new Map<string, number>())
  );

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} justifyContent="space-between" alignItems={{ sm: 'flex-end' }}>
        <Box>
          <Typography sx={archifyEyebrowSx}>Architecture diagrams · Archify</Typography>
          <Typography
            component="h3"
            sx={{
              fontFamily: ARCHIFY_FONTS.title,
              fontSize: { xs: '1.4rem', md: '1.75rem' },
              fontWeight: 500,
              letterSpacing: '-0.03em',
              color: NEBULA.text,
              mt: 0.5,
            }}
          >
            Four maps that explain the system
          </Typography>
          <Typography sx={{ color: NEBULA.muted, fontSize: '0.9375rem', lineHeight: 1.65, mt: 0.75, maxWidth: '70ch' }}>
            A curated subset of the 12 interactive Archify diagrams: platform topology, operator workflow, asset data
            flow and post-quantum migration. Open any card for present mode or browse the full set.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          <Button component={Link} to="/maps" variant="outlined" size="small" sx={{ color: NEBULA.text, borderColor: NEBULA.lineHi, textTransform: 'none' }}>
            Browse all 12 maps
          </Button>
          <Button
            href={ARCHIFY_DIAGRAMS_HUB}
            target="_blank"
            rel="noopener noreferrer"
            variant="text"
            size="small"
            sx={{ color: NEBULA.muted, textTransform: 'none' }}
          >
            Archify gallery
          </Button>
        </Stack>
      </Stack>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' },
          gap: 2,
          mt: 2.5,
        }}
      >
        {selected.map((diagram) => (
          <Box
            key={diagram.id}
            sx={{
              display: 'flex',
              flexDirection: 'column',
              border: '1px solid',
              borderColor: NEBULA.line,
              borderRadius: 3,
              overflow: 'hidden',
              bgcolor: NEBULA.panel,
            }}
          >
            <Box
              component="a"
              href={archifyDiagramHref(diagram.file, 'present')}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${diagram.previewTitle} — open present mode`}
              sx={{
                display: 'block',
                position: 'relative',
                height: { xs: 164, md: 196 },
                overflow: 'hidden',
                bgcolor: NEBULA.ink,
                borderBottom: '1px solid',
                borderColor: NEBULA.line,
                textDecoration: 'none',
              }}
            >
              <Box
                component="iframe"
                title={diagram.previewTitle}
                src={archifyDiagramHref(diagram.file, 'embed')}
                loading="lazy"
                tabIndex={-1}
                sx={{
                  position: 'absolute',
                  inset: 0,
                  width: '238%',
                  height: '238%',
                  border: 0,
                  pointerEvents: 'none',
                  transform: 'scale(0.42)',
                  transformOrigin: '0 0',
                  bgcolor: NEBULA.ink,
                }}
              />
            </Box>
            <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', flex: 1 }}>
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
                <Chip
                  size="small"
                  label={diagram.kind}
                  sx={{ bgcolor: NEBULA.raised, color: NEBULA.accentSoft, fontFamily: ARCHIFY_FONTS.mono, fontSize: '0.625rem' }}
                />
                <Typography sx={{ ml: 'auto', color: NEBULA.faint, fontFamily: ARCHIFY_FONTS.mono, fontSize: '0.625rem' }}>
                  {diagram.file}
                </Typography>
              </Stack>
              <Typography component="h4" sx={{ fontWeight: 650, fontSize: '0.95rem', color: NEBULA.text, lineHeight: 1.35 }}>
                {diagram.question}
              </Typography>
              <Typography sx={{ color: NEBULA.muted, fontSize: '0.8125rem', lineHeight: 1.55, mt: 0.75, flex: 1 }}>
                {diagram.description}
              </Typography>
              <Button
                href={archifyDiagramHref(diagram.file, 'present')}
                target="_blank"
                rel="noopener noreferrer"
                size="small"
                sx={{ alignSelf: 'flex-start', mt: 1.5, color: NEBULA.accentSoft, textTransform: 'none', px: 0 }}
              >
                Open diagram
              </Button>
            </Box>
          </Box>
        ))}
      </Box>

      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 2 }}>
        <Typography sx={{ color: NEBULA.faint, fontSize: '0.75rem' }}>
          Full catalog by category (12 total):
        </Typography>
        {categories.map(([kind, count]) => (
          <Chip
            key={kind}
            size="small"
            variant="outlined"
            label={`${kind} · ${count}`}
            sx={{ color: NEBULA.muted, borderColor: NEBULA.line }}
          />
        ))}
        <Typography sx={{ color: NEBULA.faint, fontSize: '0.75rem' }}>
          Diagrams use labeled examples and sample values where shown; control mappings are not certifications.
        </Typography>
      </Stack>
      <Typography sx={{ mt: 1, color: NEBULA.faint, fontSize: '0.75rem' }}>
        Canonical gallery:{' '}
        <Box component="a" href={ARCHIFY_SITE} target="_blank" rel="noopener noreferrer" sx={{ color: NEBULA.accentSoft }}>
          archify/site/index.html
        </Box>
      </Typography>
    </Box>
  );
};

export default FeaturedDiagrams;
