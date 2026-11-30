import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, Chip, Container, Grid, Typography } from '@mui/material';
import PublicShell from '../components/brand/PublicShell';
import ArchifyWorkflowEmbed from '../components/brand/ArchifyWorkflowEmbed';
import { platformService } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { websiteCtaSx, websiteOutlineCtaSx } from '../theme/websiteChrome';
import designSystem from '../theme/designSystem';
import { ARCHIFY_FONTS, archifyEyebrowSx, nebulaPanelSx } from '../theme/nebulaSurfaces';
import { STRIPE_PAYMENT_LINK_URL } from '../data/publicInfrastructure';

type Plan = {
  id: string;
  name: string;
  tier: string;
  amount_cents: number;
  interval: string;
  notes?: string[];
  enterprise_only?: boolean;
};

const fallbackPlans: Plan[] = [
  { id: 'trial', name: 'Trial', tier: 'free', amount_cents: 0, interval: 'month', notes: ['GitHub Pages is static. Live scans need the CLI or API.'] },
  { id: 'developer', name: 'Developer', tier: 'developer', amount_cents: 0, interval: 'month', notes: ['Apache-2.0 Community engine.'] },
  { id: 'startup', name: 'Startup', tier: 'startup', amount_cents: 49000, interval: 'month', notes: ['List price. Checkout is not live.'] },
  { id: 'professional', name: 'Professional', tier: 'professional', amount_cents: 149000, interval: 'month', notes: ['List price. Webhook is authoritative.'] },
  { id: 'enterprise', name: 'Enterprise', tier: 'enterprise', amount_cents: 0, interval: 'year', enterprise_only: true, notes: ['Custom contract via sales@rivicq.com.'] },
];

const formatPrice = (plan: Plan) => {
  if (plan.enterprise_only || plan.amount_cents === 0) {
    return plan.tier === 'free' || plan.tier === 'developer' ? '€0' : 'Custom';
  }
  return `€${Math.round(plan.amount_cents / 100)} / ${plan.interval}`;
};

const Pricing: React.FC = () => {
  const navigate = useNavigate();
  const { backendReachable } = useAuth();
  const [plans, setPlans] = React.useState<Plan[]>(fallbackPlans);
  const [note, setNote] = React.useState('List prices are configuration. Direct purchase uses a Stripe-hosted checkout page. Control mappings are not certifications.');
  const visiblePlans = plans.filter((plan) => plan.id !== 'custom');

  React.useEffect(() => {
    if (!backendReachable) return;
    platformService.plans().then((resp) => {
      if (Array.isArray(resp.data?.plans)) setPlans(resp.data.plans);
      if (resp.data?.note) setNote(resp.data.note);
    }).catch(() => { /* keep fallback catalog */ });
  }, [backendReachable]);

  return (
    <PublicShell>
      <Container maxWidth="lg" sx={{ py: { xs: 8, md: 12 }, scrollMarginTop: 96 }}>
        <Typography sx={archifyEyebrowSx}>
          Pricing · list prices + hosted checkout
        </Typography>
        <Typography
          component="h1"
          sx={{ fontFamily: ARCHIFY_FONTS.title, fontSize: { xs: '2rem', md: '2.8rem' }, fontWeight: 500, letterSpacing: '-0.04em', color: 'var(--rvq-text)', mt: 1, maxWidth: 720 }}
        >
          Community engine. Licensed control plane.
        </Typography>
        <Typography component="p" aria-live="polite" sx={{ color: 'var(--rvq-text-secondary)', mt: 2, maxWidth: 640 }}>
          {note}
        </Typography>
        <Box role="note" sx={{ ...nebulaPanelSx, mt: 2, maxWidth: 720, p: 1.75, color: 'var(--rvq-text-secondary)' }}>
          <Typography sx={{ fontSize: '0.875rem', lineHeight: 1.6 }}>
            Card numbers never touch RivicQ. Direct purchase opens a Stripe-hosted checkout page. This page does not take
            payment or mark a purchase complete; the hosted checkout is authoritative.
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5, mt: 2 }}>
          <Button
            component="a"
            href={STRIPE_PAYMENT_LINK_URL}
            target="_blank"
            rel="noopener noreferrer"
            variant="contained"
            sx={websiteCtaSx}
          >
            Buy now
          </Button>
          <Typography variant="body2" color="text.secondary">
            Opens Stripe-hosted checkout in a new tab.
          </Typography>
        </Box>

        <Grid container spacing={2} sx={{ mt: 4 }}>
          {visiblePlans.length === 0 && (
            <Grid item xs={12}>
              <Box role="status" sx={{ ...nebulaPanelSx, p: 2.5, color: 'var(--rvq-text-secondary)' }}>
                No plans were returned by the catalog. Contact sales@rivicq.com for licensing details.
              </Box>
            </Grid>
          )}
          {visiblePlans.map((plan) => (
            <Grid item xs={12} sm={6} md={4} key={plan.id}>
              <Box sx={{ ...nebulaPanelSx, p: 2.5, height: '100%' }}>
                <Chip size="small" label={plan.tier} color={plan.enterprise_only ? 'primary' : 'default'} sx={{ mb: 1.5 }} />
                <Typography component="h2" variant="h5" fontWeight={700}>{plan.name}</Typography>
                <Typography sx={{ color: 'var(--rvq-accent)', fontFamily: designSystem.font.metric, fontSize: '1.25rem', my: 1 }}>
                  {formatPrice(plan)}
                </Typography>
                {(plan.notes || []).map((n) => (
                  <Typography key={n} variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>{n}</Typography>
                ))}
                <Button
                  sx={{ mt: 2, ...(plan.enterprise_only ? websiteCtaSx : websiteOutlineCtaSx()) }}
                  variant={plan.enterprise_only ? 'contained' : 'outlined'}
                  onClick={() => navigate(plan.enterprise_only ? '/request-demo' : '/register')}
                >
                  {plan.enterprise_only ? 'Talk to sales' : 'Start'}
                </Button>
              </Box>
            </Grid>
          ))}
        </Grid>

        <ArchifyWorkflowEmbed
          diagramId="roadmap"
          kicker="Pricing · roadmap"
          title="Community scans and exports evidence. Enterprise licenses the continuous control plane — list prices are not a live PSP."
        />
      </Container>
    </PublicShell>
  );
};

export default Pricing;
