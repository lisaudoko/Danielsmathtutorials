// The payment service. It runs in Supabase as an Edge Function named "stripe",
// with "Verify JWT" switched off, because Stripe calls it too. It checks callers
// itself: Stripe by its signature, and members by their login.
//
// It needs two secrets in Supabase. They must never be in this file:
//   STRIPE_SECRET_KEY       starts with sk_
//   STRIPE_WEBHOOK_SECRET   starts with whsec_
import Stripe from 'npm:stripe@23.4.0';
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

// Must match site/src/data/plans.ts. A test checks that. The amount is compared
// with Stripe before anyone pays, so the site never shows one price and charges
// another. These IDs are for Stripe's test mode. Live mode has its own.
const prices = [
  { id: 'price_1UrUpbLN7Q7G3SAvYRSflyPa', plan: 'pro', billing: 'monthly', cents: 1299 },
  { id: 'price_1UrUq9LN7Q7G3SAvMfrSGo7N', plan: 'pro', billing: 'yearly', cents: 12099 },
  { id: 'price_1UrUsKLN7Q7G3SAvkb9DHLnD', plan: 'premium', billing: 'monthly', cents: 1999 },
  { id: 'price_1UrUsxLN7Q7G3SAvFA3esMCQ', plan: 'premium', billing: 'yearly', cents: 19999 },
];
const sites = ['http://localhost:4321', 'https://danielsmathtutorials.com', 'https://www.danielsmathtutorials.com'];
const day = 24 * 60 * 60;

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? 'missing');
const secretKeys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
const database = createClient(
  Deno.env.get('SUPABASE_URL')!,
  (Object.values(secretKeys)[0] as string | undefined) ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

/** A problem the website knows how to explain. */
class Refusal extends Error {}

async function run(name: string, values: Record<string, unknown>) {
  const { data, error } = await database.rpc(name, values);
  if (error) throw new Error(`${name}: ${error.message}`);
  return data;
}

const isMissing = (error: unknown) => error instanceof Stripe.errors.StripeError && error.code === 'resource_missing';

async function subscriptionsOf(customer: string): Promise<Stripe.Subscription[]> {
  const { data } = await stripe.subscriptions.list({ customer, status: 'all', limit: 100 });
  return data;
}
/** Still able to charge someone, or waiting for a payment. */
const isRunning = (item: Stripe.Subscription) => ['active', 'trialing', 'past_due', 'unpaid', 'paused'].includes(item.status);

/**
 * Copies what Stripe says now into the database. Messages can arrive twice or in
 * the wrong order, so it always asks Stripe instead of believing the message.
 */
async function copyPlan(customer: string) {
  const asked = new Date();
  const all = await subscriptionsOf(customer);
  const found = all
    .filter((item) => ['active', 'trialing', 'past_due'].includes(item.status))
    .map((item) => {
      const line = item.items.data[0];
      const price = prices.find((known) => known.id === line.price.id);
      // Fails loudly: someone is paying for something this file does not know.
      if (!price) throw new Error(`Unknown price ${line.price.id}`);
      return { item, line, plan: price.plan };
    })
    .sort((a, b) => Number(b.plan === 'premium') - Number(a.plan === 'premium'))[0];

  if (!found) {
    await run('save_stripe_plan', { p_customer: customer, p_asked: asked, p_plan: null });
    return;
  }
  const { item, line, plan } = found;
  const cancels = item.cancel_at_period_end || item.cancel_at !== null;
  const paidUntil = item.cancel_at ?? line.current_period_end;
  const late = item.status === 'past_due';
  // Access ends by itself if Stripe's messages ever stop. A few extra days cover
  // slow renewals, and a failed payment gets 14 days to be fixed.
  const stop = late ? line.current_period_start + 14 * day : cancels ? paidUntil : paidUntil + 3 * day;
  await run('save_stripe_plan', {
    p_customer: customer,
    p_asked: asked,
    p_plan: plan,
    p_subscription: item.id,
    p_paid_until: new Date(paidUntil * 1000),
    p_ends_at: new Date(stop * 1000),
    p_cancels: cancels,
    p_past_due: late,
  });
}

/** This member's customer record in Stripe, made the first time it is needed. */
async function customerFor(user: { id: string; email?: string }, saved: string | null): Promise<string> {
  if (saved) {
    try {
      const customer = await stripe.customers.retrieve(saved);
      if (!customer.deleted) return saved;
    } catch (error) {
      // Records made in test mode do not exist in live mode.
      if (!isMissing(error)) throw error;
    }
  }
  const customer = await stripe.customers.create(
    { email: user.email, metadata: { user_id: user.id } },
    // Two clicks at once still make one customer.
    { idempotencyKey: `customer-${user.id}-${saved ?? 'first'}` },
  );
  await run('save_stripe_customer', { p_user: user.id, p_customer: customer.id });
  return customer.id;
}

async function checkout(user: { id: string; email?: string }, saved: string | null, site: string, wanted: Record<string, unknown>) {
  const price = prices.find((item) => item.plan === wanted.plan && item.billing === wanted.billing);
  if (!price) throw new Refusal('unknown_plan');
  const actual = await stripe.prices.retrieve(price.id);
  const interval = price.billing === 'yearly' ? 'year' : 'month';
  if (
    !actual.active || actual.unit_amount !== price.cents || actual.currency !== 'usd' ||
    actual.recurring?.interval !== interval || actual.recurring.interval_count !== 1
  ) {
    console.error(`Stripe's price ${price.id} does not match the website: ${actual.unit_amount} ${actual.currency}`);
    throw new Refusal('price_mismatch');
  }

  const customer = await customerFor(user, saved);
  if ((await subscriptionsOf(customer)).some(isRunning)) {
    await copyPlan(customer);
    throw new Refusal('already_subscribed');
  }
  // Only one payment form can be open, so nobody can pay twice.
  const open = await stripe.checkout.sessions.list({ customer, status: 'open', limit: 100 });
  for (const session of open.data) await stripe.checkout.sessions.expire(session.id);

  const dark = wanted.dark === true;
  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    ui_mode: 'embedded_page',
    customer,
    client_reference_id: user.id,
    line_items: [{ price: price.id, quantity: 1 }],
    subscription_data: { metadata: { user_id: user.id } },
    return_url: `${site}/checkout/?done=1`,
    custom_text: {
      submit: { message: `Renews every ${interval} until you cancel. Cancel any time in My account.` },
    },
    branding_settings: {
      display_name: "Daniel's Math Tutorials",
      font_family: 'inter',
      border_style: 'rounded',
      // The same as --paper and --accent in site/src/styles/tokens.css.
      background_color: dark ? '#071a26' : '#ffffff',
      button_color: dark ? '#63cbdf' : '#0a6c86',
    },
  });
  return { clientSecret: session.client_secret };
}

/** The settings for Stripe's page where members change or cancel a plan. */
async function portalSettings(): Promise<string> {
  // Raise the version when the settings or prices below change.
  const version = `1-${prices.map((price) => price.id.slice(-6)).join('-')}`;
  const existing = await stripe.billingPortal.configurations.list({ active: true, limit: 100 });
  const match = existing.data.find((item) => item.metadata?.version === version);
  if (match) return match.id;

  const products = new Map<string, string[]>();
  for (const { id } of prices) {
    const { product } = await stripe.prices.retrieve(id);
    const key = typeof product === 'string' ? product : product.id;
    products.set(key, [...(products.get(key) ?? []), id]);
  }
  const made = await stripe.billingPortal.configurations.create({
    metadata: { version },
    features: {
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      customer_update: { enabled: false },
      subscription_cancel: { enabled: true, mode: 'at_period_end' },
      subscription_update: {
        enabled: true,
        default_allowed_updates: ['price'],
        products: [...products].map(([product, ids]) => ({ product, prices: ids })),
        // Moving up is charged at once, for the time left only. Moving down waits
        // for the end of the time already paid for.
        proration_behavior: 'always_invoice',
        schedule_at_period_end: { conditions: [{ type: 'decreasing_item_amount' }, { type: 'shortening_interval' }] },
      },
    },
  });
  return made.id;
}

async function portal(customer: string | null, site: string) {
  if (!customer) throw new Refusal('no_subscription');
  const session = await stripe.billingPortal.sessions.create({
    customer,
    configuration: await portalSettings(),
    return_url: `${site}/account/?billing=1`,
  });
  return { url: session.url };
}

/** Stops renewals, for someone closing their account. */
async function cancel(customer: string | null) {
  if (!customer) return { cancelled: 0 };
  const running = (await subscriptionsOf(customer)).filter(isRunning);
  for (const item of running) {
    // A plan change waiting for the end of the period must be let go first.
    if (item.schedule) await stripe.subscriptionSchedules.release(typeof item.schedule === 'string' ? item.schedule : item.schedule.id);
    if (!item.cancel_at_period_end && item.cancel_at === null) await stripe.subscriptions.update(item.id, { cancel_at_period_end: true });
  }
  await copyPlan(customer);
  return { cancelled: running.length };
}

async function forMember(request: Request, site: string) {
  const token = request.headers.get('authorization')?.replace(/^Bearer /i, '');
  const { data: { user } } = token ? await database.auth.getUser(token) : { data: { user: null } };
  if (!user) return { status: 401, body: { error: 'not_logged_in' } };

  const wanted = await request.json().catch(() => ({}));
  const person = await run('stripe_person', { p_user: user.id });
  if (wanted.action === 'checkout') {
    if (person.closed) throw new Refusal('account_closed');
    return { status: 200, body: await checkout(user, person.customer, site, wanted) };
  }
  if (wanted.action === 'portal') return { status: 200, body: await portal(person.customer, site) };
  if (wanted.action === 'cancel') return { status: 200, body: await cancel(person.customer) };
  if (wanted.action === 'refresh') {
    if (person.customer) await copyPlan(person.customer);
    return { status: 200, body: { done: true } };
  }
  throw new Refusal('unknown_action');
}

async function fromStripe(request: Request, signature: string): Promise<Response> {
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      await request.text(), signature, Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? 'missing',
      undefined, Stripe.createSubtleCryptoProvider(),
    );
  } catch (error) {
    console.error('A message did not have a valid signature.', error);
    return new Response('Invalid signature', { status: 400 });
  }
  if (event.type === 'checkout.session.completed' || event.type.startsWith('customer.subscription.')) {
    const { customer } = event.data.object as { customer: string | { id: string } | null };
    // If this fails, Stripe sees an error and sends the message again later.
    if (customer) await copyPlan(typeof customer === 'string' ? customer : customer.id);
  }
  return Response.json({ received: true });
}

Deno.serve(async (request) => {
  const signature = request.headers.get('stripe-signature');
  if (signature) {
    try {
      return await fromStripe(request, signature);
    } catch (error) {
      console.error(error);
      return new Response('Failed', { status: 500 });
    }
  }

  const site = request.headers.get('origin') ?? '';
  if (!sites.includes(site)) return new Response('Not allowed', { status: 403 });
  const headers = {
    'Access-Control-Allow-Origin': site,
    'Access-Control-Allow-Headers': request.headers.get('access-control-request-headers') ?? 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  try {
    const { status, body } = await forMember(request, site);
    return Response.json(body, { status, headers });
  } catch (error) {
    if (error instanceof Refusal) return Response.json({ error: error.message }, { status: 409, headers });
    console.error(error);
    return Response.json({ error: 'failed' }, { status: 500, headers });
  }
});
