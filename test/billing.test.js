const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const Stripe = require('stripe');
const { connect, migrate } = require('../server/db');
const { createApp } = require('../server/app');

const SECRET = 'whsec_test', PASSWORD = 'correct horse battery';
const real = new Stripe('sk_test_not_real');
let db, server, base;
const sent = [], checkouts = [], cancelled = [];
const invoiceFor = {};

const stripe = {
  webhooks: real.webhooks, // real signature checking
  checkout: { sessions: { create: async p => { checkouts.push(p); return { url: 'https://checkout.stripe.test/x' }; } } },
  paymentIntents: { retrieve: async () => ({ latest_charge: { receipt_url: 'https://receipt.test/1' } }) },
  invoicePayments: { list: async q => ({ data: invoiceFor[q.payment.payment_intent] ? [{ invoice: invoiceFor[q.payment.payment_intent] }] : [] }) },
  subscriptions: { update: async () => ({}), cancel: async id => { cancelled.push(id); } }
};
const premiumFile = path.join(os.tmpdir(), `prem-test-${process.pid}.js`);

test.before(async () => {
  fs.writeFileSync(premiumFile, "const PREM={num:{d:['A heading','PAID TEXT'],q:[['PAID QUESTION','1','2','3','4','x']]}};");
  db = await connect();
  await migrate(db);
  await new Promise(done => {
    server = createApp({ db, secret: 'test', limitScale: 20, appUrl: 'http://app.test', stripe, webhookSecret: SECRET, premiumFile, mail: async m => sent.push(m) })
      .listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; done(); });
  });
});
test.after(async () => { server.close(); await db.close(); fs.unlinkSync(premiumFile); });

function browser() {
  const jar = {};
  return async (method, url, body) => {
    const r = await fetch(base + url, {
      method,
      headers: { ...(body && { 'Content-Type': 'application/json' }), Cookie: Object.entries(jar).map(x => x.join('=')).join('; ') },
      body: body && JSON.stringify(body)
    });
    for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); jar[k] = v; }
    const text = await r.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* script */ }
    return { status: r.status, body: json, text };
  };
}

let n = 0;
async function family() {
  const parent = browser(), email = `buyer${++n}@example.com`;
  await parent('POST', '/api/signup', { email, password: PASSWORD, role: 'parent', over18: true, agree: true });
  await parent('POST', '/api/confirm', { token: sent.at(-1).text.match(/confirm\.html#(\S+)/)[1], password: PASSWORD });
  const made = (await parent('POST', '/api/students', { firstName: 'Kay', agree: true })).body;
  const kid = browser();
  await kid('POST', '/api/login', { code: made.code });
  const [{ account_id }] = await db.query('SELECT account_id FROM students WHERE id=$1', [made.id]);
  const meta = product => ({ accountId: String(account_id), studentId: String(made.id), product });
  return { parent, kid, id: made.id, meta };
}

async function hook(type, object, id = `evt_${++n}`, secret = SECRET) {
  const payload = JSON.stringify({ id, type, data: { object } });
  const r = await fetch(base + '/api/stripe/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'stripe-signature': real.webhooks.generateTestHeaderString({ payload, secret }) },
    body: payload
  });
  return r.status;
}
const bought = (meta, pi) => ({ mode: 'payment', payment_status: 'paid', payment_intent: pi, amount_total: 35000, currency: 'jmd', customer: 'cus_1', metadata: meta });
const month = 30 * 86400;
const invoice = (meta, sub, id, end) => ({ id, amount_paid: 150000, currency: 'jmd', hosted_invoice_url: 'https://invoice.test/1',
  parent: { subscription_details: { subscription: sub, metadata: meta } }, lines: { data: [{ period: { end } }] } });
const me = async kid => (await kid('GET', '/api/me')).body;
const soon = () => Math.floor(Date.now() / 1000) + month;

test('the price comes from the server, and only a parent can buy, for their own child', async () => {
  const a = await family(), b = await family();
  assert.equal((await a.parent('POST', '/api/checkout', { product: 'pack_25', studentId: a.id, price: 1, amount: 1 })).status, 200);
  assert.equal(checkouts.at(-1).line_items[0].price_data.unit_amount, 35000);
  assert.equal(checkouts.at(-1).line_items[0].price_data.currency, 'jmd');
  assert.equal((await a.kid('POST', '/api/checkout', { product: 'pack_25', studentId: a.id })).status, 403);
  assert.equal((await browser()('POST', '/api/checkout', { product: 'pack_25', studentId: a.id })).status, 401);
  assert.equal((await a.parent('POST', '/api/checkout', { product: 'pack_25', studentId: b.id })).status, 404);
  assert.equal((await a.parent('POST', '/api/checkout', { product: 'free_money', studentId: a.id })).status, 400);
});

test('nothing is given without a signed webhook, and each event counts once', async () => {
  const f = await family();
  await f.parent('GET', '/billing.html?paid=1');
  assert.equal(await hook('checkout.session.completed', bought(f.meta('pack_25'), 'pi_a'), 'evt_forged', 'whsec_wrong'), 400);
  assert.equal((await me(f.kid)).cred.paid, 0);
  for (let i = 0; i < 3; i++) assert.equal(await hook('checkout.session.completed', bought(f.meta('pack_25'), 'pi_a'), 'evt_same'), 200);
  await hook('checkout.session.async_payment_succeeded', bought(f.meta('pack_25'), 'pi_a'));
  assert.equal((await me(f.kid)).cred.paid, 25);
  const bill = (await f.parent('GET', '/api/billing')).body;
  assert.equal(bill.payments.length, 1);
  assert.equal(bill.payments[0].receipt, 'https://receipt.test/1');
});

test('premium content is sent only to a Premium student', async () => {
  const f = await family();
  const before = await f.kid('GET', '/api/premium.js');
  assert.match(before.text, /A heading/);
  assert.doesNotMatch(before.text, /PAID/);
  assert.doesNotMatch((await browser()('GET', '/api/premium.js')).text, /PAID/);
  assert.equal((await browser()('GET', '/prem.js')).status, 404);
  await hook('checkout.session.completed', bought(f.meta('premium_season'), 'pi_season'));
  assert.match((await f.kid('GET', '/api/premium.js')).text, /PAID QUESTION/);
  assert.deepEqual([(await me(f.kid)).plan, (await me(f.kid)).cred.premium], ['premium', 50]);
  assert.equal((await f.parent('POST', '/api/checkout', { product: 'premium_month', studentId: f.id })).status, 409);
});

test('exam season questions top up each month, and it ends', async () => {
  const f = await family();
  await hook('checkout.session.completed', bought(f.meta('premium_season'), 'pi_months'));
  await db.query(`UPDATE subscriptions SET ai_left=0 WHERE student_id=$1`, [f.id]);
  assert.equal((await me(f.kid)).cred.premium, 0);
  await db.query(`UPDATE subscriptions SET started_at = now() - interval '40 days' WHERE student_id=$1`, [f.id]);
  assert.equal((await me(f.kid)).cred.premium, 50);
  await db.query(`UPDATE subscriptions SET ends_at = now() - interval '1 minute' WHERE student_id=$1`, [f.id]);
  assert.equal((await me(f.kid)).plan, 'free');
});

test('monthly Premium: start, renew, failed payment, cancel', async () => {
  const f = await family(), meta = f.meta('premium_month'), end = soon();
  await hook('invoice.paid', invoice(meta, 'sub_1', 'in_1', end));
  assert.equal((await me(f.kid)).plan, 'premium');
  await db.query('UPDATE subscriptions SET ai_left=3 WHERE stripe_id=$1', ['sub_1']);
  await hook('invoice.paid', invoice(meta, 'sub_1', 'in_1', end)); // same period again: no refill
  assert.equal((await me(f.kid)).cred.premium, 3);
  await hook('invoice.paid', invoice(meta, 'sub_1', 'in_2', end + month));
  assert.equal((await me(f.kid)).cred.premium, 50);
  await hook('invoice.payment_failed', invoice(meta, 'sub_1', 'in_3', end + 2 * month));
  const [{ id, status }] = await db.query('SELECT id, status FROM subscriptions WHERE stripe_id=$1', ['sub_1']);
  assert.equal(status, 'past_due');
  const other = await family();
  assert.equal((await other.parent('POST', '/api/billing/cancel', { id })).status, 404);
  assert.equal((await f.parent('POST', '/api/billing/cancel', { id })).status, 200);
  assert.equal((await me(f.kid)).plan, 'premium', 'paid-for time stays');
  await hook('customer.subscription.deleted', { id: 'sub_1', ended_at: Math.floor(Date.now() / 1000) - 5 });
  assert.equal((await me(f.kid)).plan, 'free');
});

test('a full refund or dispute takes back what was bought; a won dispute returns it', async () => {
  const f = await family();
  await hook('checkout.session.completed', bought(f.meta('pack_50'), 'pi_r'));
  await hook('charge.refunded', { payment_intent: 'pi_r', refunded: false });
  assert.equal((await me(f.kid)).cred.paid, 50, 'part refund keeps them');
  await db.query('UPDATE credits SET paid=40 WHERE student_id=$1', [f.id]);
  await hook('charge.dispute.created', { payment_intent: 'pi_r' });
  assert.equal((await me(f.kid)).cred.paid, 0);
  await hook('charge.dispute.closed', { payment_intent: 'pi_r', status: 'won' });
  assert.equal((await me(f.kid)).cred.paid, 40);
  await hook('charge.refunded', { payment_intent: 'pi_r', refunded: true });
  assert.equal((await me(f.kid)).cred.paid, 0);

  await hook('invoice.paid', invoice(f.meta('premium_month'), 'sub_r', 'in_r', soon()));
  invoiceFor.pi_sub = 'in_r';
  await hook('charge.refunded', { payment_intent: 'pi_sub', refunded: true });
  assert.equal((await me(f.kid)).plan, 'free');
  assert.deepEqual(cancelled, ['sub_r']);
});

test('an event that arrives too early is retried, not lost', async () => {
  const f = await family();
  assert.equal(await hook('charge.refunded', { payment_intent: 'pi_early', refunded: true }, 'evt_early'), 500);
  await hook('checkout.session.completed', bought(f.meta('pack_25'), 'pi_early'));
  assert.equal(await hook('charge.refunded', { payment_intent: 'pi_early', refunded: true }, 'evt_early'), 200);
  assert.equal((await me(f.kid)).cred.paid, 0);
});
