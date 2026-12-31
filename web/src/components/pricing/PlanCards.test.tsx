import React from 'react';
import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import PlanCards from './PlanCards';
import { COMMERCIAL_PLANS, FALLBACK_PLANS, formatPlanPrice, normalizePlatformPlans } from '../../data/plans';

describe('public plan catalog', () => {
  it('maps catalog tiers to public names and list prices', () => {
    expect(COMMERCIAL_PLANS.map((plan) => plan.id)).toEqual(['startup', 'professional', 'enterprise']);
    expect(COMMERCIAL_PLANS.map((plan) => plan.name)).toEqual(['Startup', 'Growth', 'Enterprise']);
    expect(formatPlanPrice(COMMERCIAL_PLANS[0])).toBe('€490 / month');
    expect(formatPlanPrice(COMMERCIAL_PLANS[1])).toBe('€1,490 / month');
    expect(formatPlanPrice(COMMERCIAL_PLANS[2])).toBe('Custom');
    expect(formatPlanPrice(FALLBACK_PLANS.find((plan) => plan.id === 'trial')!)).toBe('€0');
    expect(formatPlanPrice(FALLBACK_PLANS.find((plan) => plan.id === 'developer')!)).toBe('€0');
    expect(formatPlanPrice(FALLBACK_PLANS.find((plan) => plan.id === 'enterprise')!)).toBe('Custom');
  });

  it('drops non-public plans and renames Growth consistently', () => {
    const normalized = normalizePlatformPlans([
      { id: 'hidden', name: 'Hidden', tier: 'x', amount_cents: 1, interval: 'month', public: false },
      ...FALLBACK_PLANS.map((plan) => ({ ...plan })),
    ]);
    expect(normalized.some((plan) => plan.id === 'hidden')).toBe(false);
    expect(normalized.find((plan) => plan.id === 'professional')?.name).toBe('Growth');
  });

  it('renders commercial plans with truthful badges and selects them', () => {
    const onSelect = jest.fn();
    render(<PlanCards plans={COMMERCIAL_PLANS} onSelect={onSelect} />);

    expect(screen.getAllByText(/List price · Stripe-hosted checkout/i)).toHaveLength(2);
    expect(screen.getAllByText(/Enterprise licence · custom contract/i)).toHaveLength(1);
    expect(screen.queryByText(/checkout is live|buy now/i)).toBeNull();

    const requestButtons = screen.getAllByRole('button', { name: /Request access/i });
    expect(requestButtons).toHaveLength(2);
    fireEvent.click(requestButtons[0]);
    fireEvent.click(requestButtons[1]);
    fireEvent.click(screen.getByRole('button', { name: /Talk to sales/i }));

    expect(onSelect).toHaveBeenNthCalledWith(1, expect.objectContaining({ id: 'startup' }));
    expect(onSelect).toHaveBeenNthCalledWith(2, expect.objectContaining({ id: 'professional', name: 'Growth' }));
    expect(onSelect).toHaveBeenNthCalledWith(3, expect.objectContaining({ id: 'enterprise', enterprise_only: true }));
  });
});
