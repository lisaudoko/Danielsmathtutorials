import { describe, expect, it } from 'vitest';
import { plans, usd, yearlySaving } from '../src/data/plans';

describe('plans', () => {
  it('formats US dollars', () => {
    expect(usd(999)).toBe('$9.99');
    expect(usd(12099)).toBe('$120.99');
  });

  it('never overstates the yearly saving', () => {
    expect(yearlySaving({ monthly: 999, yearly: 9999 })).toBe(16);
    expect(yearlySaving({ monthly: 1299, yearly: 12099 })).toBe(22);
  });

  it('makes yearly cheaper than twelve months on every paid plan', () => {
    for (const plan of plans) {
      if (plan.price) expect(plan.price.yearly).toBeLessThan(plan.price.monthly * 12);
    }
  });
});
