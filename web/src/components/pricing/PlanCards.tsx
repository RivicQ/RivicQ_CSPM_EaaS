import React from 'react';
import { Box, Button, Chip, Stack, Typography } from '@mui/material';
import type { PlatformPlan } from '../../data/plans';
import { formatPlanPrice, planLimit } from '../../data/plans';
import { ARCHIFY_FONTS, NEBULA } from '../../theme/nebulaSurfaces';
import { websiteCtaSx, websiteOutlineCtaSx } from '../../theme/websiteChrome';
import { STRIPE_PAYMENT_LINK_URL } from '../../data/publicInfrastructure';

type PlanCardsProps = {
  plans: readonly PlatformPlan[];
  onSelect: (plan: PlatformPlan) => void;
  compact?: boolean;
};

const isContactPlan = (plan: PlatformPlan) =>
  Boolean(plan.enterprise_only) || plan.id === 'enterprise' || plan.id === 'custom';

const cardBadge = (plan: PlatformPlan): string => {
  if (isContactPlan(plan)) return 'Enterprise licence · custom contract';
  if (plan.amount_cents === 0) return 'Community / evaluation';
  return STRIPE_PAYMENT_LINK_URL ? 'List price · Stripe-hosted checkout' : 'List price · checkout not live';
};

const actionLabel = (plan: PlatformPlan): string => {
  if (isContactPlan(plan)) return 'Talk to sales';
  if (plan.amount_cents === 0) return 'Explore Community';
  return 'Request access';
};

const limitsFor = (plan: PlatformPlan, compact: boolean): string[] => {
  const base = [
    `${planLimit(plan.workspaces, 'workspace')}`,
    `${planLimit(plan.scans_per_month, 'scans / month')}`,
    `${planLimit(plan.users, 'users')}`,
    `${planLimit(plan.retention_days, 'days retention')}`,
  ];
  if (compact) return base;
  return [
    ...base,
    `${planLimit(plan.cloud_accounts, 'cloud accounts')}`,
    `${planLimit(plan.cboms, 'CBOMs')}`,
    `${planLimit(plan.api_calls_per_month, 'API calls / month')}`,
    `Support: ${plan.support || 'configured with contract'}`,
  ];
};

const planNote = (plan: PlatformPlan): string | null => {
  if (isContactPlan(plan)) return (plan.notes || [])[0] || null;
  if (plan.amount_cents > 0) {
    return STRIPE_PAYMENT_LINK_URL
      ? 'List price. Checkout is Stripe-hosted; RivicQ confirms the plan and entitlements after payment.'
      : 'List price. Request access or contact sales@rivicq.com to confirm terms.';
  }
  return (plan.notes || [])[0] || null;
};

const PlanCards: React.FC<PlanCardsProps> = ({ plans, onSelect, compact = false }) => {
  const fourUp = plans.length >= 4;
  return (
  <Box
    sx={{
      display: 'grid',
      gridTemplateColumns: fourUp
        ? { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(4, minmax(0, 1fr))' }
        : { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' },
      gap: 2,
      alignItems: 'stretch',
    }}
  >
    {plans.map((plan) => {
      const contact = isContactPlan(plan);
      const featured = plan.id === 'professional';
      return (
        <Box
          key={plan.id}
          sx={{
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            p: { xs: 2.25, md: 2.75 },
            borderRadius: 3,
            border: '1px solid',
            borderColor: featured ? NEBULA.accentSoft : NEBULA.line,
            bgcolor: NEBULA.panel,
            boxShadow: featured ? `0 24px 60px -36px ${NEBULA.accent}` : 'none',
          }}
        >
          <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
            <Box>
              <Typography
                component="h3"
                sx={{
                  fontFamily: ARCHIFY_FONTS.title,
                  fontSize: '1.35rem',
                  fontWeight: 600,
                  letterSpacing: '-0.02em',
                  color: NEBULA.text,
                }}
              >
                {plan.name}
              </Typography>
              {plan.id === 'professional' && (
                <Typography sx={{ color: NEBULA.faint, fontSize: '0.6875rem', mt: 0.25 }}>
                  Catalog tier: Professional
                </Typography>
              )}
            </Box>
            {featured && <Chip size="small" label="Growth" color="primary" variant="outlined" />}
          </Stack>

          <Typography
            sx={{
              fontFamily: ARCHIFY_FONTS.title,
              fontSize: { xs: '1.8rem', md: '2rem' },
              fontWeight: 600,
              letterSpacing: '-0.03em',
              color: NEBULA.text,
              mt: 1.5,
            }}
          >
            {formatPlanPrice(plan)}
          </Typography>
          <Typography sx={{ color: NEBULA.faint, fontSize: '0.75rem', mt: 0.5, minHeight: '1.1em' }}>
            {cardBadge(plan)}
          </Typography>

          <Stack component="ul" spacing={0.75} sx={{ mt: 2, mb: 2, pl: 2.25, flex: 1 }}>
            {limitsFor(plan, compact).map((line, index) => (
              <Typography
                component="li"
                key={`${plan.id}-${line}-${index}`}
                sx={{ color: NEBULA.muted, fontSize: '0.8125rem', lineHeight: 1.5 }}
              >
                {line}
              </Typography>
            ))}
          </Stack>

          {!compact && planNote(plan) && (
            <Typography sx={{ color: NEBULA.faint, fontSize: '0.75rem', lineHeight: 1.5, mb: 2 }}>
              {planNote(plan)}
            </Typography>
          )}

          <Button
            fullWidth
            variant={featured || contact ? 'contained' : 'outlined'}
            onClick={() => onSelect(plan)}
            sx={featured || contact ? websiteCtaSx : websiteOutlineCtaSx()}
          >
            {actionLabel(plan)}
          </Button>
        </Box>
      );
    })}
  </Box>
  );
};

export default PlanCards;
