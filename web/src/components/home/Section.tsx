import React from 'react';
import { Box, Container, Typography } from '@mui/material';
import { ARCHIFY_FONTS, NEBULA, archifyEyebrowSx } from '../../theme/nebulaSurfaces';

type SectionProps = {
  id: string;
  children: React.ReactNode;
  labelledBy?: string;
  sx?: Record<string, unknown>;
};

/** One homepage section: anchors, scroll offset and the shared 1536px grid. */
export const Section: React.FC<SectionProps> = ({ id, children, labelledBy, sx }) => (
  <Box
    component="section"
    id={id}
    aria-labelledby={labelledBy}
    sx={{
      position: 'relative',
      py: { xs: 5, md: 8 },
      scrollMarginTop: 96,
      borderTop: '1px solid',
      borderColor: NEBULA.line,
      ...sx,
    }}
  >
    <Container maxWidth="xl" sx={{ position: 'relative', zIndex: 1 }}>
      {children}
    </Container>
  </Box>
);

type SectionIntroProps = {
  id?: string;
  eyebrow: string;
  title: React.ReactNode;
  lede?: React.ReactNode;
  aside?: React.ReactNode;
  maxWidth?: number;
};

/** Eyebrow + h2 + lede block used at the top of every homepage section. */
export const SectionIntro: React.FC<SectionIntroProps> = ({
  id,
  eyebrow,
  title,
  lede,
  aside,
  maxWidth = 820,
}) => (
  <Box
    sx={{
      display: 'flex',
      flexDirection: { xs: 'column', md: aside ? 'row' : 'column' },
      gap: 2,
      justifyContent: 'space-between',
      alignItems: { md: aside ? 'flex-end' : 'flex-start' },
      mb: { xs: 3, md: 4 },
    }}
  >
    <Box sx={{ maxWidth }}>
      <Typography sx={archifyEyebrowSx}>{eyebrow}</Typography>
      <Typography
        id={id}
        component="h2"
        sx={{
          fontFamily: ARCHIFY_FONTS.title,
          fontWeight: 500,
          letterSpacing: '-0.035em',
          lineHeight: 1.1,
          color: NEBULA.text,
          fontSize: { xs: '1.65rem', md: '2.25rem' },
          mt: 1,
          textWrap: 'balance',
        }}
      >
        {title}
      </Typography>
      {lede && (
        <Typography
          sx={{
            color: NEBULA.muted,
            fontSize: { xs: '0.95rem', md: '1.0625rem' },
            lineHeight: 1.65,
            mt: 1.25,
            maxWidth: '68ch',
          }}
        >
          {lede}
        </Typography>
      )}
    </Box>
    {aside && <Box sx={{ flexShrink: 0, display: 'flex', gap: 1, flexWrap: 'wrap' }}>{aside}</Box>}
  </Box>
);

export default Section;
