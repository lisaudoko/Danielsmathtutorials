import { describe, expect, it } from 'vitest';
import { perDay, plans, tutoringPrice, usd, yearlySaving } from '../src/data/plans';

describe('plans', () => {
  it('takes the member discount off tutoring', () => {
    expect([tutoringPrice('free'), tutoringPrice('pro'), tutoringPrice('premium')]).toEqual([999, 879, 759]);
  });

  it('formats US dollars', () => {
    expect(usd(999)).toBe('$9.99');
    expect(usd(12099)).toBe('$120.99');
  });

  it('never overstates the yearly saving', () => {
    expect(yearlySaving({ monthly: 999, yearly: 9999 })).toBe(16);
    expect(yearlySaving({ monthly: 1299, yearly: 12099 })).toBe(22);
  });

  it('never understates the cost of a day', () => {
    expect(perDay({ monthly: 1299, yearly: 12099 }, 'monthly')).toBe('$0.43');
    expect(perDay({ monthly: 1299, yearly: 12099 }, 'yearly')).toBe('$0.34');
    expect(perDay({ monthly: 1999, yearly: 19999 }, 'monthly')).toBe('$0.66');
    expect(perDay({ monthly: 1999, yearly: 19999 }, 'yearly')).toBe('$0.55');
  });

  it('makes yearly cheaper than twelve months on every paid plan', () => {
    for (const plan of plans) {
      if (plan.price) expect(plan.price.yearly).toBeLessThan(plan.price.monthly * 12);
    }
  });
});
