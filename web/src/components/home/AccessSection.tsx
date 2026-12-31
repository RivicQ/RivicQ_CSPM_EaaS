import React from 'react';
import { Box, Button, Chip, Stack, Typography } from '@mui/material';
import { Link, useNavigate } from 'react-router-dom';
import Section, { SectionIntro } from './Section';
import PlanCards from '../pricing/PlanCards';
import {
  BETA_OFFERS,
  BETA_STEPS,
  CONSOLE_ACCESS,
} from '../../data/websiteContent';
import { COMMERCIAL_PLANS, type PlatformPlan } from '../../data/plans';
import { STRIPE_PAYMENT_LINK_URL } from '../../data/publicInfrastructure';
import { ARCHIFY_FONTS, NEBULA } from '../../theme/nebulaSurfaces';
import { websiteCtaSx, websiteOutlineCtaSx } from '../../theme/websiteChrome';

const panelSx = {
  border: '1px solid',
  borderColor: NEBULA.line,
  bgcolor: NEBULA.panel,
  borderRadius: 3,
  p: { xs: 2, md: 2.5 },
} as const;

const monoLabelSx = {
  fontFamily: ARCHIFY_FONTS.mono,
  fontSize: '0.6875rem',
  letterSpacing: '0.12em',
  textTransform: 'uppercase',
  color: NEBULA.faint,
} as const;

const AccessSection: React.FC = () => {
  const navigate = useNavigate();

  const selectPlan = (plan: PlatformPlan) => {
    if (plan.enterprise_only || plan.id === 'enterprise' || plan.id === 'custom') {
      navigate('/request-demo');
      return;
    }
    navigate('/beta');
  };

  return (
    <>
      <Section id="pricing" labelledBy="pricing-title">
        <SectionIntro
          id="pricing-title"
          eyebrow="Pricing and subscriptions"
          title="Community is free. Commercial plans are transparent list prices."
          lede="The Community engine is Apache-2.0 at no cost. Startup and Growth are EUR list prices per month from the platform catalog; Enterprise is a custom contract. Card data never touches RivicQ — purchase uses a Stripe-hosted payment link, and entitlements are provisioned only after payment is verified server-side."
          aside={
            <Button component={Link} to="/pricing" size="small" variant="outlined" sx={websiteOutlineCtaSx()}>
              Full pricing page
            </Button>
          }
        />

        <PlanCards plans={COMMERCIAL_PLANS} onSelect={selectPlan} />

        <Box
          sx={{
            ...panelSx,
            mt: 2.5,
            display: 'flex',
            flexDirection: { xs: 'column', md: 'row' },
            alignItems: { md: 'center' },
            justifyContent: 'space-between',
            gap: 2,
          }}
        >
          <Box>
            <Typography sx={monoLabelSx}>Purchase path</Typography>
            <Typography sx={{ color: NEBULA.muted, fontSize: '0.875rem', lineHeight: 1.6, mt: 0.75, maxWidth: '78ch' }}>
              Startup and Growth list prices above are not self-service on this static site. A Stripe-hosted payment link
              is available for direct purchase; plan assignment and entitlements are confirmed by RivicQ after payment.
              Enterprise is scoped and signed directly with sales@rivicq.com.
            </Typography>
          </Box>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{ flexShrink: 0 }}>
            {STRIPE_PAYMENT_LINK_URL && (
              <Button
                size="small"
                variant="contained"
                href={STRIPE_PAYMENT_LINK_URL}
                target="_blank"
                rel="noopener noreferrer"
                sx={websiteCtaSx}
              >
                Stripe-hosted checkout
              </Button>
            )}
            <Button
              size="small"
              variant="outlined"
              href="mailto:sales@rivicq.com?subject=RivicQ%20plan%20enquiry"
              sx={websiteOutlineCtaSx()}
            >
              Email sales
            </Button>
          </Stack>
        </Box>

        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 2 }}>
          <Chip size="small" label="Trial and Developer: €0 community / evaluation" variant="outlined" sx={{ color: NEBULA.muted, borderColor: NEBULA.line }} />
          <Chip size="small" label="Startup: €490 / month list" variant="outlined" sx={{ color: NEBULA.muted, borderColor: NEBULA.line }} />
          <Chip size="small" label="Growth (catalog: Professional): €1,490 / month list" variant="outlined" sx={{ color: NEBULA.muted, borderColor: NEBULA.line }} />
          <Chip size="small" label="Enterprise: custom contract" variant="outlined" sx={{ color: NEBULA.muted, borderColor: NEBULA.line }} />
        </Stack>
      </Section>

      <Section id="beta" labelledBy="beta-title">
        <SectionIntro
          id="beta-title"
          eyebrow="Beta access"
          title="Evaluate the platform with RivicQ guidance."
          lede="The beta gives qualified teams access to the Community scanning workflow, the labelled console walkthrough and early enterprise surfaces. It is a manual review process, not instant self-service signup."
          aside={
            <Button component={Link} to="/beta" size="small" variant="contained" sx={websiteCtaSx}>
              Apply for Beta Access
            </Button>
          }
        />

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 5fr) minmax(0, 7fr)' },
            gap: 3,
            alignItems: 'start',
          }}
        >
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
              Who can apply: security architects, platform and DevSecOps engineers, and cryptography or compliance leads
              evaluating cryptographic inventory and PQC readiness.
            </Typography>
          </Box>

          <Box sx={panelSx}>
            <Typography sx={monoLabelSx}>How an application is processed</Typography>
            <Box
              component="ol"
              sx={{
                m: 0,
                mt: 1.5,
                pl: 0,
                listStyle: 'none',
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
                gap: 2,
              }}
            >
              {BETA_STEPS.map((step) => (
                <Box component="li" key={step.step}>
                  <Typography sx={{ fontFamily: ARCHIFY_FONTS.mono, fontSize: '0.75rem', color: NEBULA.accentSoft }}>
                    {step.step}
                  </Typography>
                  <Typography sx={{ fontWeight: 650, fontSize: '0.95rem', color: NEBULA.text, mt: 0.25, mb: 0.5 }}>
                    {step.title}
                  </Typography>
                  <Typography sx={{ color: NEBULA.muted, fontSize: '0.8125rem', lineHeight: 1.6 }}>{step.body}</Typography>
                </Box>
              ))}
            </Box>
            <Typography sx={{ color: NEBULA.faint, fontSize: '0.75rem', lineHeight: 1.55, mt: 1.75 }}>
              On this static build the application form validates your details and prepares an email to
              sales@rivicq.com. Nothing is stored by this site unless the EaaS beta intake endpoint is configured.
            </Typography>
          </Box>
        </Box>
      </Section>

      <Section id="console" labelledBy="console-title">
        <SectionIntro
          id="console-title"
          eyebrow="Console access"
          title="Real sessions need the deployed engine."
          lede="Console Access opens the authenticated workspace at /login. This GitHub Pages build has no authentication backend, so sign-in and registration explain their availability and route you to the labelled interactive demo instead."
        />

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' },
            gap: 2,
          }}
        >
          {CONSOLE_ACCESS.map((item) => (
            <Box key={item.title} sx={{ ...panelSx, display: 'flex', flexDirection: 'column' }}>
              <Typography component="h3" sx={{ fontWeight: 650, fontSize: '1rem', color: NEBULA.text, mb: 1 }}>
                {item.title}
              </Typography>
              <Typography sx={{ color: NEBULA.muted, fontSize: '0.875rem', lineHeight: 1.65, flex: 1 }}>
                {item.body}
              </Typography>
              <Button
                component={Link}
                to={item.action.to}
                size="small"
                variant="outlined"
                sx={{ ...websiteOutlineCtaSx(), alignSelf: 'flex-start', mt: 2 }}
              >
                {item.action.label}
              </Button>
            </Box>
          ))}
        </Box>
        <Typography sx={{ mt: 2, color: NEBULA.faint, fontSize: '0.75rem', lineHeight: 1.55 }}>
          When the separately deployed API is reachable, /login and /register create real server-issued sessions.
          Enterprise entitlements require a valid licence and are enforced server-side, never in the browser.
        </Typography>
      </Section>

      <Section id="get-started" labelledBy="get-started-title">
        <Box
          sx={{
            border: '1px solid',
            borderColor: NEBULA.accentSoft,
            borderRadius: 4,
            p: { xs: 3, md: 5 },
            background: `radial-gradient(120% 140% at 0% 0%, ${NEBULA.raised} 0%, ${NEBULA.panel} 55%)`,
            textAlign: 'center',
          }}
        >
          <Typography sx={monoLabelSx}>Start now</Typography>
          <Typography
            id="get-started-title"
            component="h2"
            sx={{
              fontFamily: ARCHIFY_FONTS.title,
              fontWeight: 500,
              letterSpacing: '-0.035em',
              lineHeight: 1.12,
              fontSize: { xs: '1.75rem', md: '2.5rem' },
              color: NEBULA.text,
              mt: 1.25,
              mx: 'auto',
              maxWidth: 820,
              textWrap: 'balance',
            }}
          >
            Start with open source. Evaluate the platform. Adopt enterprise when scope demands it.
          </Typography>
          <Typography sx={{ color: NEBULA.muted, fontSize: { xs: '0.95rem', md: '1.0625rem' }, lineHeight: 1.65, mt: 1.5, mx: 'auto', maxWidth: '62ch' }}>
            Run the CLI on an authorized repository, bring the evidence to your security review, and talk to us when
            you need tenant-scoped operations, connectors and governance.
          </Typography>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.5}
            justifyContent="center"
            alignItems="center"
            sx={{ mt: 3 }}
            flexWrap="wrap"
            useFlexGap
          >
            <Button
              variant="contained"
              size="large"
              href="https://github.com/RivicQ/RivicQ_CSPM_EaaS"
              target="_blank"
              rel="noopener noreferrer"
              sx={websiteCtaSx}
            >
              Explore Open Source
            </Button>
            <Button component={Link} to="/beta" variant="outlined" size="large" sx={websiteOutlineCtaSx()}>
              Request Beta Access
            </Button>
            <Button
              component={Link}
              to="/request-demo"
              variant="text"
              size="large"
              sx={{ color: NEBULA.muted, textTransform: 'none', '&:hover': { color: NEBULA.text } }}
            >
              Talk to sales
            </Button>
          </Stack>
        </Box>
      </Section>
    </>
  );
};

export default AccessSection;
