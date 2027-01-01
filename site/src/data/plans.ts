// The membership tiers. Pages read from here, so prices and features change in
// this file only. When Stripe is connected, its prices must match these exactly.
//
// The owner decided that Free includes every reading lesson and its quiz, and
// that videos and tutoring features are paid. Free quizzes use shards, and paid
// plans have no shard limit. The owner chose the prices. PLACEHOLDERS: the other features.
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

/** One-on-one tutoring, chosen by the owner. Paid plans take a percentage off. */
export const tutoring = { cents: 999, minutes: 30, percentOff: { free: 0, pro: 12, premium: 24 } };

/** What one session costs on a plan, rounded down to a whole cent. */
export const tutoringPrice = (plan: PlanId) => Math.floor((tutoring.cents * (100 - tutoring.percentOff[plan])) / 100);

export const plans: Plan[] = [
  {
    id: 'free',
    name: 'Free',
    summary: 'Read every lesson and test yourself.',
    price: null,
    action: 'Sign up free',
    features: ['All reading lessons', 'A quiz at the end of every lesson', 'Up to 10 quiz shards, with 3 back every hour', 'A selection of worksheets', 'Saved progress'],
  },
  {
    id: 'pro',
    name: 'Pro',
    summary: 'Video lessons and extra practice to learn on your own.',
    price: { monthly: 1299, yearly: 12099 },
    action: 'Choose Pro',
    features: ['Everything in Free', 'Quizzes with no shard limit', 'All video lessons, unlocked in order as you finish each lesson', 'Danny, an AI math assistant in lessons, with 1,000 tokens a month (longer answers use more)', 'Extra practice sets with worked solutions', 'Every worksheet and answer key', 'Progress reports', `${tutoring.percentOff.pro}% off one-on-one tutoring`],
  },
  {
    id: 'premium',
    name: 'Premium',
    summary: 'Everything in Pro, plus help from a tutor.',
    price: { monthly: 1999, yearly: 19999 },
    action: 'Choose Premium',
    features: ['Everything in Pro', 'Watch video lessons in any order', '2,000 tokens a month for Danny, the AI math assistant', 'Earn 50 more tokens for each unit you finish in your grade', 'Send in questions for a tutor to answer', 'Test prep study plans', `${tutoring.percentOff.premium}% off one-on-one tutoring`],
  },
];

export const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** Cost of one day, rounded up to a whole cent so it is never understated. */
export const perDay = (price: { monthly: number; yearly: number }, billing: 'monthly' | 'yearly') =>
  usd(Math.ceil((billing === 'yearly' ? price.yearly : price.monthly * 12) / 365));

/** Whole percent saved by paying yearly, rounded down so it is never overstated. */
export const yearlySaving = (price: { monthly: number; yearly: number }) =>
  Math.floor((1 - price.yearly / (price.monthly * 12)) * 100);
