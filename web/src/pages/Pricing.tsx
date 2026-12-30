import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, Container, Stack, Typography } from '@mui/material';
import PublicShell from '../components/brand/PublicShell';
import ArchifyWorkflowEmbed from '../components/brand/ArchifyWorkflowEmbed';
import PlanCards from '../components/pricing/PlanCards';
import { platformService } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { websiteCtaSx, websiteOutlineCtaSx } from '../theme/websiteChrome';
import { ARCHIFY_FONTS, NEBULA, archifyEyebrowSx, nebulaPanelSx } from '../theme/nebulaSurfaces';
import { STRIPE_PAYMENT_LINK_URL } from '../data/publicInfrastructure';
import { FALLBACK_PLANS, normalizePlatformPlans, type PlatformPlan } from '../data/plans';

const DEFAULT_NOTE =
  'List prices are configuration from the platform catalog (EUR; Startup and Growth are per month). Self-service checkout is not live on the API — a Stripe-hosted payment link is available for direct purchase, and RivicQ confirms the plan after payment. Control mappings are not certifications.';

const PLAN_GUIDE = [
  {
    title: 'Community and evaluation',
    body:
      'The engine, CLI, scanners, policy gate and CycloneDX CBOM export are Apache-2.0 at no cost. Trial and Developer entries describe evaluation limits; they are not Enterprise licences.',
  },
  {
    title: 'Startup and Growth',
    body:
      'Paid tiers add workspace, scan, cloud-account, user and retention limits from the catalog. Prices are list prices; billing terms and entitlements are confirmed in writing before or at purchase.',
  },
  {
    title: 'Enterprise and Custom',
    body:
      'Scoped and signed directly with sales@rivicq.com. Enterprise unlocks the licensed control plane, configured connectors, governance evidence and contracted support.',
  },
] as const;

const Pricing: React.FC = () => {
  const navigate = useNavigate();
  const { backendReachable } = useAuth();
  const [plans, setPlans] = React.useState<PlatformPlan[]>(() =>
    normalizePlatformPlans(FALLBACK_PLANS.filter((plan) => plan.id !== 'custom').map((plan) => ({ ...plan })))
  );
  const [note, setNote] = React.useState(DEFAULT_NOTE);

  React.useEffect(() => {
    if (!backendReachable) return;
    platformService
      .plans()
      .then((resp) => {
        if (Array.isArray(resp.data?.plans)) {
          setPlans(
            normalizePlatformPlans(resp.data.plans as PlatformPlan[]).filter((plan) => plan.id !== 'custom')
          );
        }
        if (resp.data?.note) setNote(`${resp.data.note} ${DEFAULT_NOTE}`);
      })
      .catch(() => {
        /* keep the catalog fallback */
      });
  }, [backendReachable]);

  const selectPlan = (plan: PlatformPlan) => {
    if (plan.enterprise_only || plan.id === 'enterprise' || plan.id === 'custom') {
      navigate('/request-demo');
      return;
    }
    if (plan.amount_cents === 0) {
      navigate('/register');
      return;
    }
    navigate('/beta');
  };

  return (
    <PublicShell>
      <Container maxWidth="xl" sx={{ py: { xs: 7, md: 10 }, scrollMarginTop: 96 }}>
        <Typography sx={archifyEyebrowSx}>Pricing · list prices and hosted checkout</Typography>
        <Typography
          component="h1"
          sx={{
            fontFamily: ARCHIFY_FONTS.title,
            fontSize: { xs: '2rem', md: '2.8rem' },
            fontWeight: 500,
            letterSpacing: '-0.04em',
            color: NEBULA.text,
            mt: 1,
            maxWidth: 820,
          }}
        >
          Community engine. Licensed control plane.
        </Typography>
        <Typography sx={{ color: NEBULA.muted, mt: 2, maxWidth: '72ch', lineHeight: 1.65 }}>{note}</Typography>

        <Box
          role="note"
          sx={{
            ...nebulaPanelSx,
            mt: 2.5,
            maxWidth: 860,
            p: { xs: 2, md: 2.25 },
            display: 'flex',
            flexDirection: { xs: 'column', sm: 'row' },
            alignItems: { sm: 'center' },
            justifyContent: 'space-between',
            gap: 2,
          }}
        >
          <Box>
            <Typography sx={{ fontFamily: ARCHIFY_FONTS.mono, fontSize: '0.6875rem', letterSpacing: '0.12em', textTransform: 'uppercase', color: NEBULA.faint }}>
              Stripe checkout status
            </Typography>
            <Typography sx={{ color: NEBULA.muted, fontSize: '0.875rem', lineHeight: 1.6, mt: 0.5 }}>
              {STRIPE_PAYMENT_LINK_URL
                ? 'A Stripe-hosted payment link is configured for direct purchase. Card data never touches RivicQ, no Stripe secret key is present in this frontend, and plan assignment is confirmed by RivicQ after payment.'
                : 'No Stripe payment link is configured for this build. Request access or email sales@rivicq.com and the team will invoice or confirm terms directly.'}
            </Typography>
          </Box>
          {STRIPE_PAYMENT_LINK_URL ? (
            <Button
              component="a"
              href={STRIPE_PAYMENT_LINK_URL}
              target="_blank"
              rel="noopener noreferrer"
              variant="contained"
              size="small"
              sx={{ ...websiteCtaSx, flexShrink: 0 }}
            >
              Open Stripe-hosted checkout
            </Button>
          ) : (
            <Button
              component="a"
              href="mailto:sales@rivicq.com?subject=RivicQ%20plan%20enquiry"
              variant="outlined"
              size="small"
              sx={{ ...websiteOutlineCtaSx(), flexShrink: 0 }}
            >
              Email sales
            </Button>
          )}
        </Box>

        <Box sx={{ mt: 4 }}>
          <PlanCards plans={plans} onSelect={selectPlan} />
        </Box>

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' },
            gap: 2,
            mt: 3,
          }}
        >
          {PLAN_GUIDE.map((item) => (
            <Box key={item.title} sx={{ ...nebulaPanelSx, p: 2.5 }}>
              <Typography component="h2" sx={{ fontWeight: 650, fontSize: '1rem', color: NEBULA.text, mb: 1 }}>
                {item.title}
              </Typography>
              <Typography sx={{ color: NEBULA.muted, fontSize: '0.875rem', lineHeight: 1.65 }}>{item.body}</Typography>
            </Box>
          ))}
        </Box>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mt: 3 }} flexWrap="wrap" useFlexGap>
          <Button variant="outlined" size="small" onClick={() => navigate('/beta')} sx={websiteOutlineCtaSx()}>
            Request access
          </Button>
          <Button variant="contained" size="small" onClick={() => navigate('/request-demo')} sx={websiteCtaSx}>
            Talk to sales
          </Button>
          <Button
            variant="text"
            size="small"
            onClick={() => navigate('/')}
            sx={{ color: NEBULA.muted, textTransform: 'none' }}
          >
            Read the product overview
          </Button>
        </Stack>

        <Box sx={{ mt: 5 }}>
          <ArchifyWorkflowEmbed
            diagramId="roadmap"
            kicker="Pricing · roadmap"
            title="Community scans and exports evidence. Enterprise licenses the continuous control plane — list prices are not a live PSP."
          />
        </Box>
      </Container>
    </PublicShell>
  );
};

export default Pricing;
