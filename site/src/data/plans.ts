// The membership tiers. Pages read from here, so prices and features change in
// this file only. When Stripe is connected, its prices must match these exactly.
//
// PLACEHOLDERS: the owner has not confirmed any price or feature below.
export type PlanId = 'free' | 'pro' | 'premium';

export interface Plan {
  id: PlanId;
  name: string;
  summary: string;
  /** US cents, so no rounding errors. Null for the free plan. */
  price: { monthly: number; yearly: number } | null;
  action: string;
  features: string[];
}

export const plans: Plan[] = [
  {
    id: 'free',
    name: 'Free',
    summary: 'Explore and get started.',
    price: null,
    action: 'Sign up free',
    features: ['Topics for every grade', 'Sample practice questions', 'A selection of worksheets', 'Saved progress'],
  },
  {
    id: 'pro',
    name: 'Pro',
    summary: 'Full lessons and practice to learn on your own.',
    price: { monthly: 999, yearly: 9999 },
    action: 'Choose Pro',
    features: ['Everything in Free', 'All video lessons', 'Full practice sets with worked solutions', 'Every worksheet and answer key', 'Progress reports'],
  },
  {
    id: 'premium',
    name: 'Premium',
    summary: 'Everything in Pro, plus help from a tutor.',
    price: { monthly: 1299, yearly: 12099 },
    action: 'Choose Premium',
    features: ['Everything in Pro', 'Monthly live group Q&A', 'Send in questions for a tutor to answer', 'Test prep study plans', 'Member prices on one-on-one tutoring'],
  },
];

export const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** Whole percent saved by paying yearly, rounded down so it is never overstated. */
export const yearlySaving = (price: { monthly: number; yearly: number }) =>
  Math.floor((1 - price.yearly / (price.monthly * 12)) * 100);
