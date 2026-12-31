import React from 'react';
import { Box, Button, Chip, Stack, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import Section, { SectionIntro } from './Section';
import HomeScanDemo from './HomeScanDemo';
import { SHOWCASE_CARDS } from '../../data/websiteContent';
import { NEBULA } from '../../theme/nebulaSurfaces';
import { websiteCtaSx, websiteOutlineCtaSx } from '../../theme/websiteChrome';

const staticHref = (target: string) => `${process.env.PUBLIC_URL || ''}/${target.replace(/^\//, '')}`;

const cardSx = {
  border: '1px solid',
  borderColor: NEBULA.line,
  bgcolor: NEBULA.panel,
  borderRadius: 3,
  p: 2.25,
  height: '100%',
} as const;

const ShowcaseSection: React.FC = () => (
  <Section id="showcase" labelledBy="showcase-title">
    <SectionIntro
      id="showcase-title"
      eyebrow="Product showcase"
      title="Follow a scan from target to evidence — then try it."
      lede="The showcase shows what the console surfaces, how cryptographic risk is represented and how a finding becomes an actionable task. The in-page scan is an interactive demonstration with clearly labelled sample data unless a deployed API is connected."
      aside={
        <Chip
          size="small"
          label="Demonstration data is labelled"
          variant="outlined"
          sx={{ color: NEBULA.muted, borderColor: NEBULA.lineHi }}
        />
      }
    />

    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 7fr) minmax(0, 5fr)' },
        gap: 3,
        alignItems: 'start',
      }}
    >
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
        {SHOWCASE_CARDS.map((card) => (
          <Box key={card.title} sx={cardSx}>
            <Typography component="h3" sx={{ fontWeight: 650, fontSize: '1rem', color: NEBULA.text, mb: 1 }}>
              {card.title}
            </Typography>
            <Typography sx={{ color: NEBULA.muted, fontSize: '0.875rem', lineHeight: 1.65 }}>{card.body}</Typography>
          </Box>
        ))}
      </Box>

      <Box
        sx={{
          border: '1px solid',
          borderColor: NEBULA.lineHi,
          bgcolor: NEBULA.raised,
          borderRadius: 3,
          p: { xs: 2, md: 2.5 },
        }}
      >
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 1 }}>
          <Typography component="h3" sx={{ fontWeight: 650, fontSize: '1.05rem', color: NEBULA.text }}>
            Interactive scan demonstration
          </Typography>
          <Chip size="small" label="Sample data unless the API is live" color="info" variant="outlined" />
        </Stack>
        <Typography sx={{ color: NEBULA.muted, fontSize: '0.875rem', lineHeight: 1.6, mb: 1.5 }}>
          Enter a public repository or website to start the labelled demo scan in the console. With the deployed API
          configured, the same panel runs a scoped scan against the target you name.
        </Typography>
        <HomeScanDemo />
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{ mt: 2.5 }} flexWrap="wrap" useFlexGap>
          <Button component={Link} to="/demo" size="small" variant="contained" sx={websiteCtaSx}>
            Open the guided demo
          </Button>
          <Button component={Link} to="/dashboard" size="small" variant="outlined" sx={websiteOutlineCtaSx()}>
            Console overview
          </Button>
          <Button
            size="small"
            variant="text"
            href={staticHref('marketing/showcase.html')}
            target="_blank"
            rel="noopener noreferrer"
            sx={{ color: NEBULA.muted, textTransform: 'none' }}
          >
            Original showcase page
          </Button>
        </Stack>
      </Box>
    </Box>
  </Section>
);

export default ShowcaseSection;
