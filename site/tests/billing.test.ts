import { expect, test } from 'vitest';
import service from '../../supabase/functions/stripe/index.ts?raw';
import { publishableKey } from '../src/data/billing';
import { plans, tutoring, usd } from '../src/data/plans';
import assistant from '../../supabase/functions/assistant/index.ts?raw';

test('the payment service charges the prices the site shows', () => {
  const listed = [...service.matchAll(/id: 'price_\w+', plan: '(\w+)', billing: '(\w+)', cents: (\d+)/g)].map(([, plan, billing, cents]) => `${plan} ${billing} ${cents}`);
  const shown = plans.flatMap((plan) => plan.price ? [`${plan.id} monthly ${plan.price.monthly}`, `${plan.id} yearly ${plan.price.yearly}`] : []);
  expect(listed).toEqual(shown);
});


test('the payment service charges the tutoring price the site shows', () => {
  const { free, pro, premium } = tutoring.percentOff;
  expect(service).toContain(`cents: ${tutoring.cents}, minutes: ${tutoring.minutes}, percentOff: { free: ${free}, pro: ${pro}, premium: ${premium} }`);
});

test('the assistant quotes the prices the site charges', () => {
  for (const plan of plans) {
    if (plan.price) expect(assistant).toContain(`${plan.name} is ${usd(plan.price.monthly)} a month or ${usd(plan.price.yearly)} a year`);
  }
  const { pro, premium } = tutoring.percentOff;
  expect(assistant).toContain(`${usd(tutoring.cents)} for ${tutoring.minutes} minutes, ${pro}% off with Pro and ${premium}% off with Premium`);
});

test('no secret key is in the code', () => {
  expect(service).not.toMatch(/(sk|rk)_(test|live)_|whsec_\w/);
  expect(publishableKey).toMatch(/^(pk_\w+)?$/);
});
