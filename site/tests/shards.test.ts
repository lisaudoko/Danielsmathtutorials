import { expect, test } from 'vitest';
import sql from '../../supabase/schema.sql?raw';
import { mostShards, nextShards, shardsPerHour } from '../src/lib/shards';

const minute = 60_000;

test('says how many shards come next, and when', () => {
  expect(nextShards({ amount: 0, nextAt: 42 * minute }, 0)).toBe('3 more in 42 minutes');
  expect(nextShards({ amount: 8, nextAt: 30 * minute }, 0)).toBe('2 more in 30 minutes');
  expect(nextShards({ amount: 9, nextAt: 10_000 }, 0)).toBe('1 more in 1 minute');
  expect(nextShards({ amount: 5, nextAt: 0 }, minute)).toBe('3 more in 1 minute');
  expect(nextShards({ amount: 10, nextAt: null }, 0)).toBe('You have as many as you can hold');
});

test('the wording matches the rules in the database', () => {
  expect(sql).toContain(`least(${mostShards}, mine.amount + ${shardsPerHour} * hours)`);
});
