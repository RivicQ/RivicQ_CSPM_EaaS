export type PlatformPlan = {
  id: string;
  name: string;
  tier: string;
  currency?: string;
  amount_cents: number;
  interval: string;
  public?: boolean;
  workspaces?: number;
  scans_per_month?: number;
  cloud_accounts?: number;
  cboms?: number;
  users?: number;
  api_calls_per_month?: number;
  retention_days?: number;
  support?: string;
  enterprise_only?: boolean;
  notes?: string[];
};

/**
 * Mirrors internal/platform/catalog.go. Prices are list prices in euro cents,
 * not live Stripe products until a payment adapter is configured.
 */
export const FALLBACK_PLANS: readonly PlatformPlan[] = [
  {
    id: 'trial',
    name: 'Trial',
    tier: 'free',
    currency: 'EUR',
    amount_cents: 0,
    interval: 'month',
    public: true,
    workspaces: 1,
    scans_per_month: 10,
    cloud_accounts: 0,
    cboms: 5,
    users: 2,
    api_calls_per_month: 1000,
    retention_days: 14,
    support: 'community',
    notes: ['GitHub Pages is static. Live scans need the CLI or a running API.'],
  },
  {
    id: 'developer',
    name: 'Developer',
    tier: 'developer',
    currency: 'EUR',
    amount_cents: 0,
    interval: 'month',
    public: true,
    workspaces: 1,
    scans_per_month: 50,
    cloud_accounts: 0,
    cboms: 25,
    users: 3,
    api_calls_per_month: 5000,
    retention_days: 30,
    support: 'community',
    notes: ['Apache-2.0 Community engine. Not an Enterprise license.'],
  },
  {
    id: 'startup',
    name: 'Startup',
    tier: 'startup',
    currency: 'EUR',
    amount_cents: 49000,
    interval: 'month',
    public: true,
    workspaces: 3,
    scans_per_month: 250,
    cloud_accounts: 2,
    cboms: 100,
    users: 10,
    api_calls_per_month: 25000,
    retention_days: 90,
    support: 'email',
    notes: ['List price. Checkout is disabled until a payment adapter is configured.'],
  },
  {
    id: 'professional',
    name: 'Professional',
    tier: 'professional',
    currency: 'EUR',
    amount_cents: 149000,
    interval: 'month',
    public: true,
    workspaces: 10,
    scans_per_month: 1000,
    cloud_accounts: 10,
    cboms: 500,
    users: 50,
    api_calls_per_month: 100000,
    retention_days: 180,
    support: 'priority',
    notes: ['List price. Entitlements activate only after a verified payment webhook.'],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    tier: 'enterprise',
    currency: 'EUR',
    amount_cents: 0,
    interval: 'year',
    public: true,
    workspaces: -1,
    scans_per_month: -1,
    cloud_accounts: -1,
    cboms: -1,
    users: -1,
    api_calls_per_month: -1,
    retention_days: 365,
    support: 'named',
    enterprise_only: true,
    notes: ['Custom contract via sales@rivicq.com. Cloning GitHub does not grant this tier.'],
  },
  {
    id: 'custom',
    name: 'Custom',
    tier: 'custom',
    currency: 'EUR',
    amount_cents: 0,
    interval: 'year',
    public: true,
    workspaces: -1,
    scans_per_month: -1,
    cloud_accounts: -1,
    cboms: -1,
    users: -1,
    api_calls_per_month: -1,
    retention_days: 365,
    support: 'named',
    enterprise_only: true,
    notes: ['PoC, government, and IBM co-sell packaging. Not a self-serve SKU.'],
  },
];

export const displayPlanName = (plan: Pick<PlatformPlan, 'id' | 'name'>): string => {
  if (plan.id === 'professional') return 'Growth';
  return plan.name;
};

export const formatPlanPrice = (plan: PlatformPlan): string => {
  if (plan.enterprise_only || plan.id === 'enterprise' || plan.id === 'custom') return 'Custom';
  if (plan.amount_cents === 0) return '€0';
  const amount = new Intl.NumberFormat('en-US').format(Math.round(plan.amount_cents / 100));
  const cadence = plan.interval === 'month' ? 'month' : plan.interval;
  return `€${amount} / ${cadence}`;
};

export const planLimit = (value: number | undefined, unit: string): string => {
  if (value === undefined) return 'Configured per contract';
  if (value < 0) return 'Unlimited';
  return `${value.toLocaleString('en-US')} ${unit}`;
};

export const normalizePlatformPlans = (plans: PlatformPlan[]): PlatformPlan[] =>
  plans
    .filter((plan) => plan.public !== false)
    .map((plan) => ({
      ...plan,
      name: displayPlanName(plan),
    }));

export const COMMERCIAL_PLANS: readonly PlatformPlan[] = FALLBACK_PLANS.filter((plan) =>
  ['startup', 'professional', 'enterprise'].includes(plan.id)
).map((plan) => ({ ...plan, name: displayPlanName(plan) }));
