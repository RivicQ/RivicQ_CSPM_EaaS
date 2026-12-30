import React from 'react';
import { Link } from 'react-router-dom';
import { Box, Button, Chip, Container, Stack, Typography } from '@mui/material';
import PublicShell from '../components/brand/PublicShell';
import BetaAccessForm from '../components/brand/BetaAccessForm';
import {
  ARCHIFY_FONTS,
  NEBULA,
  archifyAuraLayersSx,
  archifyEyebrowSx,
  archifyTitleSx,
} from '../theme/nebulaSurfaces';
import { BETA_OFFERS, BETA_STEPS } from '../data/websiteContent';
import { websiteOutlineCtaSx } from '../theme/websiteChrome';

const REPO_BETA_DOC = 'https://github.com/RivicQ/RivicQ_CSPM_EaaS/blob/main/BETA_PROGRAM.md';

const panelSx = {
  border: '1px solid',
  borderColor: NEBULA.line,
  bgcolor: NEBULA.panel,
  borderRadius: 3,
  p: { xs: 2, md: 2.75 },
} as const;

const monoLabelSx = {
  fontFamily: ARCHIFY_FONTS.mono,
  fontSize: '0.6875rem',
  fontWeight: 600,
  letterSpacing: '0.12em',
  textTransform: 'uppercase',
  color: NEBULA.faint,
} as const;

const BetaAccess: React.FC = () => (
  <PublicShell>
    <Box sx={{ position: 'relative', overflow: 'hidden', borderBottom: '1px solid', borderColor: NEBULA.line }}>
      <Box aria-hidden sx={archifyAuraLayersSx.radial} />
      <Container maxWidth="xl" sx={{ position: 'relative', zIndex: 1, pt: { xs: 7, md: 10 }, pb: { xs: 6, md: 8 } }}>
        <Typography sx={archifyEyebrowSx}>Beta access · RivicQ CSPM</Typography>
        <Typography
          component="h1"
          sx={{ ...archifyTitleSx, fontSize: { xs: '2.1rem', md: '3rem' }, mt: 1.25, mb: 2, maxWidth: 860 }}
        >
          Evaluate RivicQ CSPM in the beta programme.
        </Typography>
        <Typography sx={{ color: NEBULA.muted, fontSize: { xs: '1rem', md: '1.1rem' }, lineHeight: 1.65, maxWidth: '66ch' }}>
          The beta is open to qualified security, platform and cryptography teams. Tell us what you need to evaluate;
          RivicQ reviews every request by hand and replies from sales@rivicq.com.
        </Typography>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 2.5 }}>
          <Chip size="small" label="Manual review" variant="outlined" sx={{ color: NEBULA.muted, borderColor: NEBULA.lineHi }} />
          <Chip size="small" label="No payment details requested" variant="outlined" sx={{ color: NEBULA.muted, borderColor: NEBULA.lineHi }} />
          <Chip size="small" label="Submission is not approval" variant="outlined" sx={{ color: NEBULA.muted, borderColor: NEBULA.lineHi }} />
        </Stack>
      </Container>
    </Box>

    <Container maxWidth="xl" sx={{ py: { xs: 5, md: 7 } }}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 5fr) minmax(0, 7fr)' },
          gap: 3,
          alignItems: 'start',
        }}
      >
        <Stack spacing={2}>
          <Box sx={panelSx}>
            <Typography sx={monoLabelSx}>What the beta provides</Typography>
            <Stack component="ul" spacing={1} sx={{ m: 0, mt: 1.5, pl: 2.25 }}>
              {BETA_OFFERS.map((offer) => (
                <Typography component="li" key={offer} sx={{ color: NEBULA.muted, fontSize: '0.875rem', lineHeight: 1.6 }}>
                  {offer}
                </Typography>
              ))}
            </Stack>
            <Typography sx={{ color: NEBULA.faint, fontSize: '0.75rem', lineHeight: 1.55, mt: 1.75 }}>
              The beta does not include live Stripe checkout, hosted production databases, SSO handshake, automated SIEM
              forwarding or SOC 2 / ISO 27001 certificates.
            </Typography>
          </Box>

          <Box sx={panelSx}>
            <Typography sx={monoLabelSx}>How applications are processed</Typography>
            <Stack spacing={1.75} sx={{ mt: 1.5 }}>
              {BETA_STEPS.map((step) => (
                <Box key={step.step}>
                  <Typography sx={{ fontFamily: ARCHIFY_FONTS.mono, fontSize: '0.75rem', color: NEBULA.accentSoft }}>
                    {step.step}
                  </Typography>
                  <Typography sx={{ fontWeight: 650, fontSize: '0.95rem', color: NEBULA.text, mt: 0.25 }}>
                    {step.title}
                  </Typography>
                  <Typography sx={{ color: NEBULA.muted, fontSize: '0.8125rem', lineHeight: 1.6, mt: 0.25 }}>
                    {step.body}
                  </Typography>
                </Box>
              ))}
            </Stack>
          </Box>

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} flexWrap="wrap" useFlexGap>
            <Button
              size="small"
              variant="outlined"
              href={REPO_BETA_DOC}
              target="_blank"
              rel="noopener noreferrer"
              sx={websiteOutlineCtaSx()}
            >
              Read the beta programme
            </Button>
            <Button
              size="small"
              variant="text"
              component={Link}
              to="/request-demo"
              sx={{ color: NEBULA.muted, textTransform: 'none' }}
            >
              Prefer a sales conversation?
            </Button>
          </Stack>
        </Stack>

        <Box sx={{ ...panelSx, borderColor: NEBULA.lineHi, bgcolor: NEBULA.raised }}>
          <Typography component="h2" sx={{ fontFamily: ARCHIFY_FONTS.title, fontWeight: 500, fontSize: { xs: '1.4rem', md: '1.75rem' }, letterSpacing: '-0.025em', color: NEBULA.text }}>
            Apply for beta access
          </Typography>
          <Typography sx={{ color: NEBULA.muted, fontSize: '0.875rem', lineHeight: 1.6, mt: 0.75, mb: 2.25 }}>
            Fields marked required are validated against the same limits as the beta intake API. If the intake endpoint is
            not connected, the form prepares an email draft instead of submitting.
          </Typography>
          <BetaAccessForm />
        </Box>
      </Box>
    </Container>
  </PublicShell>
);

export default BetaAccess;
