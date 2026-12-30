import { expect, test } from 'vitest';
import service from '../../supabase/functions/stripe/index.ts?raw';
import { courses } from '../src/data/courses';
import { fit, resized } from '../src/components/lesson/useMovableBox';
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

test('the assistant and the database agree on tokens', async () => {
  const schema = (await import('../../supabase/schema.sql?raw')).default;
  expect(schema).toContain("when 'premium' then 2000 when 'pro' then 1000");
  expect(schema).toContain('earned = earned + 50');
  expect(assistant).toContain('Pro gets 1,000 a month and Premium 2,000');
  expect(assistant).toContain('earns 50 more');
  // Every course the database does not treat as college has its grade's own name.
  for (const course of courses) expect(course.slug.startsWith('calculus-') ? 'college' : course.slug).toBe(course.grade);
});

test('the floating assistant stays within its size limits and on the screen', () => {
  const start = { x: 20, y: 236, width: 384, height: 544 };
  // Dragged far up and right: as large as allowed, with the bottom left corner still.
  expect(resized(start, 'ne', 900, -900, 1280, 800)).toEqual({ x: 20, y: 60, width: 560, height: 720 });
  expect(resized(start, 'ne', -900, 900, 1280, 800)).toEqual({ x: 20, y: 428, width: 288, height: 352 });
  // One edge changes one direction, and stops at the screen's edge.
  expect(resized(start, 'e', 40, 40, 1280, 800)).toEqual({ ...start, width: 424 });
  expect(resized(start, 'w', -900, 0, 1280, 800)).toEqual({ ...start, x: 8, width: 396 });
  expect(resized(start, 's', 0, 900, 1280, 800)).toEqual({ ...start, height: 556 });
  expect(fit({ ...start, x: -500, y: 5000 }, 1280, 800)).toEqual({ x: 8, y: 248, width: 384, height: 544 });
  // A phone is narrower than the usual smallest width.
  expect(fit({ ...start, width: 560 }, 280, 600)).toMatchObject({ x: 8, width: 264 });
});

test('the plans advertise the tokens the database gives', () => {
  const listed = (id: string) => plans.find((plan) => plan.id === id)!.features.join(' | ');
  expect(listed('pro')).toContain('1,000 tokens a month');
  expect(listed('premium')).toContain('2,000 tokens a month');
  expect(listed('premium')).toContain('Earn 50 more tokens');
});

test('no secret key is in the code', () => {
  expect(service).not.toMatch(/(sk|rk)_(test|live)_|whsec_\w/);
  expect(publishableKey).toMatch(/^(pk_\w+)?$/);
});
