import { expect, test } from 'vitest';
import service from '../../supabase/functions/stripe/index.ts?raw';
import { publishableKey } from '../src/data/billing';
import { plans } from '../src/data/plans';

test('the payment service charges the prices the site shows', () => {
  const listed = [...service.matchAll(/id: 'price_\w+', plan: '(\w+)', billing: '(\w+)', cents: (\d+)/g)].map(([, plan, billing, cents]) => `${plan} ${billing} ${cents}`);
  const shown = plans.flatMap((plan) => plan.price ? [`${plan.id} monthly ${plan.price.monthly}`, `${plan.id} yearly ${plan.price.yearly}`] : []);
  expect(listed).toEqual(shown);
});


test('no secret key is in the code', () => {
  expect(service).not.toMatch(/(sk|rk)_(test|live)_|whsec_\w/);
  expect(publishableKey).toMatch(/^(pk_\w+)?$/);
});
