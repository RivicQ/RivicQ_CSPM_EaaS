import React from 'react';
import { Box, Button, Chip, Stack, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import { CheckCircleOutline, GitHub, LockOutlined } from '@mui/icons-material';
import Section, { SectionIntro } from './Section';
import {
  ENTERPRISE_JOURNEY,
  OPEN_SOURCE_FEATURES,
  OPEN_SOURCE_LIMITS,
  OPEN_SOURCE_STEPS,
  OS_TO_ENTERPRISE,
} from '../../data/websiteContent';
import { ARCHIFY_FONTS, NEBULA } from '../../theme/nebulaSurfaces';
import { websiteCtaSx, websiteOutlineCtaSx } from '../../theme/websiteChrome';

const REPO_URL = 'https://github.com/RivicQ/RivicQ_CSPM_EaaS';
const staticHref = (target: string) => `${process.env.PUBLIC_URL || ''}/${target.replace(/^\//, '')}`;

const panelSx = {
  border: '1px solid',
  borderColor: NEBULA.line,
  bgcolor: NEBULA.panel,
  borderRadius: 3,
  p: { xs: 2, md: 2.5 },
} as const;

const OpenSourceSection: React.FC = () => (
  <>
    <Section id="open-source" labelledBy="open-source-title">
      <SectionIntro
        id="open-source-title"
        eyebrow="Open source platform"
        title="Apache-2.0 engine. Read it, run it, gate your pipeline."
        lede="The Community edition is the public repository: the scanner CLI, static discovery, deterministic policy gate and CycloneDX CBOM export. The commercial control plane is licensed separately — cloning the repository does not grant it."
        aside={
          <>
            <Button
              size="small"
              variant="contained"
              startIcon={<GitHub />}
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              sx={websiteCtaSx}
            >
              View on GitHub
            </Button>
            <Button
              size="small"
              variant="outlined"
              href={staticHref('docs/read.html?doc=CONTRIBUTING.md')}
              target="_blank"
              rel="noopener noreferrer"
              sx={websiteOutlineCtaSx()}
            >
              Contributing guide
            </Button>
          </>
        }
      />

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 6fr) minmax(0, 6fr)' },
          gap: 3,
          alignItems: 'start',
        }}
      >
        <Box sx={panelSx}>
          <Typography sx={{ fontFamily: ARCHIFY_FONTS.mono, fontSize: '0.6875rem', letterSpacing: '0.12em', textTransform: 'uppercase', color: NEBULA.faint }}>
            Run it locally
          </Typography>
          <Stack spacing={1.75} sx={{ mt: 1.5 }}>
            {OPEN_SOURCE_STEPS.map((step, index) => (
              <Box key={step.title}>
                <Typography sx={{ fontWeight: 650, fontSize: '0.9rem', color: NEBULA.text }}>
                  {index + 1}. {step.title}
                </Typography>
                <Box
                  component="pre"
                  sx={{
                    m: 0,
                    mt: 0.75,
                    px: 1.5,
                    py: 1,
                    borderRadius: 1.5,
                    border: '1px solid',
                    borderColor: NEBULA.line,
                    bgcolor: NEBULA.ink,
                    color: NEBULA.text,
                    fontFamily: ARCHIFY_FONTS.mono,
                    fontSize: '0.78rem',
                    lineHeight: 1.55,
                    overflowX: 'auto',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                  }}
                >
                  {step.command}
                </Box>
                <Typography sx={{ color: NEBULA.muted, fontSize: '0.8125rem', lineHeight: 1.55, mt: 0.75 }}>
                  {step.note}
                </Typography>
              </Box>
            ))}
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{ mt: 2.25 }} flexWrap="wrap" useFlexGap>
            <Button
              size="small"
              variant="outlined"
              href={staticHref('docs/index.html')}
              target="_blank"
              rel="noopener noreferrer"
              sx={websiteOutlineCtaSx()}
            >
              Documentation hub
            </Button>
            <Button
              size="small"
              variant="text"
              href={`${REPO_URL}/issues`}
              target="_blank"
              rel="noopener noreferrer"
              sx={{ color: NEBULA.muted, textTransform: 'none' }}
            >
              Issues & discussions
            </Button>
          </Stack>
        </Box>

        <Stack spacing={2}>
          <Box sx={panelSx}>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
              <CheckCircleOutline sx={{ color: NEBULA.accentSoft, fontSize: 18 }} />
              <Typography component="h3" sx={{ fontWeight: 650, fontSize: '1rem', color: NEBULA.text }}>
                What developers get in the Community edition
              </Typography>
            </Stack>
            <Stack component="ul" spacing={1} sx={{ m: 0, pl: 2.25 }}>
              {OPEN_SOURCE_FEATURES.map((feature) => (
                <Typography component="li" key={feature} sx={{ color: NEBULA.muted, fontSize: '0.875rem', lineHeight: 1.6 }}>
                  {feature}
                </Typography>
              ))}
            </Stack>
          </Box>
          <Box sx={panelSx}>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
              <LockOutlined sx={{ color: NEBULA.muted, fontSize: 18 }} />
              <Typography component="h3" sx={{ fontWeight: 650, fontSize: '1rem', color: NEBULA.text }}>
                Licence boundary and what is experimental
              </Typography>
            </Stack>
            <Stack component="ul" spacing={1} sx={{ m: 0, pl: 2.25 }}>
              {OPEN_SOURCE_LIMITS.map((limit) => (
                <Typography component="li" key={limit} sx={{ color: NEBULA.muted, fontSize: '0.875rem', lineHeight: 1.6 }}>
                  {limit}
                </Typography>
              ))}
            </Stack>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 1.75 }}>
              <Chip size="small" label="Apache-2.0 · Community" variant="outlined" sx={{ color: NEBULA.muted, borderColor: NEBULA.line }} />
              <Chip size="small" label="Commercial · Enterprise" variant="outlined" sx={{ color: NEBULA.muted, borderColor: NEBULA.line }} />
              <Chip size="small" label="EaaS sandbox · beta" variant="outlined" sx={{ color: NEBULA.muted, borderColor: NEBULA.line }} />
            </Stack>
          </Box>
        </Stack>
      </Box>
    </Section>

    <Section id="journey" labelledBy="journey-title">
      <SectionIntro
        id="journey-title"
        eyebrow="Open source → enterprise"
        title="From first clone to enterprise adoption."
        lede="The path is deliberately stepwise: prove the evidence on authorized targets first, then add the licensed control plane when organisational scope requires it."
      />

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' },
          gap: 2,
        }}
      >
        {OS_TO_ENTERPRISE.map((step, index) => (
          <Box
            key={step.stage}
            sx={{
              position: 'relative',
              border: '1px solid',
              borderColor: index === OS_TO_ENTERPRISE.length - 1 ? NEBULA.accentSoft : NEBULA.line,
              bgcolor: NEBULA.panel,
              borderRadius: 3,
              p: 2.25,
              height: '100%',
            }}
          >
            <Typography
              sx={{
                fontFamily: ARCHIFY_FONTS.mono,
                fontSize: '0.6875rem',
                letterSpacing: '0.12em',
                color: NEBULA.faint,
              }}
            >
              STAGE {index + 1}
            </Typography>
            <Typography component="h3" sx={{ fontWeight: 650, fontSize: '1.05rem', color: NEBULA.text, mt: 0.5, mb: 1 }}>
              {step.stage}
            </Typography>
            <Typography sx={{ color: NEBULA.muted, fontSize: '0.875rem', lineHeight: 1.65 }}>{step.body}</Typography>
          </Box>
        ))}
      </Box>

      <Box sx={{ ...panelSx, mt: 3 }}>
        <Typography sx={{ fontFamily: ARCHIFY_FONTS.mono, fontSize: '0.6875rem', letterSpacing: '0.12em', textTransform: 'uppercase', color: NEBULA.faint }}>
          What an enterprise rollout looks like
        </Typography>
        <Box
          component="ol"
          sx={{
            m: 0,
            mt: 1.5,
            pl: 0,
            listStyle: 'none',
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: 'repeat(5, minmax(0, 1fr))' },
            gap: 2,
          }}
        >
          {ENTERPRISE_JOURNEY.map((item) => (
            <Box component="li" key={item.step}>
              <Typography sx={{ fontFamily: ARCHIFY_FONTS.mono, fontSize: '0.75rem', color: NEBULA.accentSoft, mb: 0.5 }}>
                {item.step}
              </Typography>
              <Typography sx={{ fontWeight: 650, fontSize: '0.9rem', color: NEBULA.text, mb: 0.5 }}>{item.title}</Typography>
              <Typography sx={{ color: NEBULA.muted, fontSize: '0.8125rem', lineHeight: 1.6 }}>{item.body}</Typography>
            </Box>
          ))}
        </Box>
      </Box>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mt: 3 }} flexWrap="wrap" useFlexGap>
        <Button component={Link} to="/beta" variant="contained" sx={websiteCtaSx}>
          Request Beta Access
        </Button>
        <Button component={Link} to="/request-demo" variant="outlined" sx={websiteOutlineCtaSx()}>
          Book an enterprise demo
        </Button>
        <Button component={Link} to="/pricing" variant="text" sx={{ color: NEBULA.muted, textTransform: 'none' }}>
          Compare editions and pricing
        </Button>
      </Stack>
    </Section>
  </>
);

export default OpenSourceSection;
