const test = require('node:test');
const assert = require('node:assert');
const Stripe = require('stripe');
const { connect, migrate } = require('../server/db');
const { createApp } = require('../server/app');
const { seedTutors, sweepLive, timesOn } = require('../server/live');

const SECRET = 'whsec_test', PASSWORD = 'correct horse battery', HOUR = 36e5;
const real = new Stripe('sk_test_not_real');
let db, server, base;
const sent = [], checkouts = [], refunds = [];
let refundFails = false;
const stripe = {
  webhooks: real.webhooks,
  checkout: { sessions: { create: async p => { checkouts.push(p); return { url: 'https://checkout.stripe.test/x' }; } } },
  paymentIntents: { retrieve: async () => ({}) },
  refunds: { create: async (p, o) => { if (refundFails) throw new Error('down'); refunds.push({ ...p, key: o.idempotencyKey }); } }
};
const mail = async m => sent.push(m);
const appUrl = 'http://app.test';
const sweep = now => sweepLive({ db, stripe, mail, appUrl, now });

test.before(async () => {
  db = await connect();
  await migrate(db);
  await seedTutors(db, ['daniel@tutor.test', 'two@tutor.test'], ['Daniel', 'Sam']);
  await new Promise(done => {
    server = createApp({ db, secret: 'test', limitScale: 100, appUrl, stripe, webhookSecret: SECRET, mail, adminEmail: 'admin@app.test' })
      .listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; done(); });
  });
});
test.after(async () => { server.close(); await db.close(); });

function browser() {
  const jar = {};
  return async (method, url, body) => {
    const r = await fetch(base + url, {
      method,
      headers: { ...(body && { 'Content-Type': 'application/json' }), Cookie: Object.entries(jar).map(x => x.join('=')).join('; ') },
      body: body && JSON.stringify(body)
    });
    for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); jar[k] = v; }
    return { status: r.status, body: await r.json().catch(() => null) };
  };
}
const linkIn = () => sent.at(-1).text.match(/\.html#(\S+)/)[1];

async function tutor(email) {
  const t = browser();
  await t('POST', '/api/tutor/link', { email });
  assert.equal((await t('POST', '/api/tutor/password', { token: linkIn(), password: PASSWORD })).status, 200);
  return t;
}
let n = 0;
async function family({ premium = true } = {}) {
  const parent = browser(), email = `fam${++n}@example.com`;
  await parent('POST', '/api/signup', { email, password: PASSWORD, role: 'parent', over18: true, agree: true });
  await parent('POST', '/api/confirm', { token: linkIn(), password: PASSWORD });
  const made = (await parent('POST', '/api/students', { firstName: 'Kay', agree: true })).body;
  const kid = browser();
  await kid('POST', '/api/login', { code: made.code });
  const [{ account_id }] = await db.query('SELECT account_id FROM students WHERE id=$1', [made.id]);
  if (premium) await db.query(`INSERT INTO subscriptions (account_id, student_id, plan, status, ends_at) VALUES ($1,$2,'season','active', now() + interval '90 days')`, [account_id, made.id]);
  return { parent, kid, email, id: made.id, account: String(account_id) };
}
// A weekday some days ahead, so each test has its own times.
let dayCount = 3;
function date() {
  for (;;) {
    const d = new Date(Date.now() - 5 * HOUR + dayCount++ * 24 * HOUR).toISOString().slice(0, 10);
    if (timesOn(d)[0] === '15:00') return d;
  }
}
const ask = (who, extra) => who('POST', '/api/bookings', { subject: 'cmath', topic: 'num', tutor: 'any', time: '15:00', ...extra });
async function hook(object, id = `evt_${++n}`) {
  const payload = JSON.stringify({ id, type: 'checkout.session.completed', data: { object } });
  const r = await fetch(base + '/api/stripe/webhook', {
    method: 'POST', headers: { 'stripe-signature': real.webhooks.generateTestHeaderString({ payload, secret: SECRET }) }, body: payload
  });
  return r.status;
}
const paidFor = (checkout, pi) => ({ mode: 'payment', payment_status: 'paid', payment_intent: pi,
  amount_total: checkout.line_items[0].price_data.unit_amount, currency: 'jmd', metadata: checkout.metadata });
const status = async id => (await db.query('SELECT * FROM bookings WHERE id=$1', [id]))[0];
const tutorMail = from => sent.slice(from).filter(m => m.to.endsWith('@tutor.test'));
// Asks, approves and pays. Gives back the booking number.
async function booked(f, d, { pi = `pi_${++n}`, pack = false, ...extra } = {}) {
  const { body } = await ask(f.kid, { date: d, ...extra });
  assert.equal((await f.parent('POST', `/api/bookings/${body.id}/approve`, { acceptRules: true, pack })).status, 200);
  await hook(paidFor(checkouts.at(-1), pi));
  return body.id;
}

let daniel, sam;
test('only listed tutors can make a tutor account', async () => {
  const before = sent.length;
  assert.equal((await browser()('POST', '/api/tutor/link', { email: 'stranger@example.com' })).status, 202);
  assert.equal(sent.length, before);
  daniel = await tutor('daniel@tutor.test');
  sam = await tutor('two@tutor.test');
  assert.equal((await daniel('GET', '/api/tutor')).body.name, 'Daniel');
  const f = await family();
  assert.equal((await f.parent('GET', '/api/tutor')).status, 403);
});

test('requests: STEM only, Premium only, notice, tutor hours', async () => {
  const f = await family(), free = await family({ premium: false }), d = date();
  assert.equal((await ask(f.kid, { date: d, subject: 'eng_a' })).status, 400);
  assert.equal((await ask(free.kid, { date: d })).status, 403);
  assert.equal((await ask(f.kid, { date: d, time: '12:00' })).status, 409);
  assert.equal((await ask(f.kid, { date: new Date().toISOString().slice(0, 10) })).status, 409);
  const other = await family();
  assert.equal((await ask(f.parent, { date: d, studentId: other.id })).status, 404);
});

test('two families cannot hold the same tutor and time, and the database refuses it too', async () => {
  const d = date(), a = await family(), b = await family(), c = await family();
  const first = await ask(a.kid, { date: d });
  assert.equal(first.status, 201);
  assert.equal((await ask(b.kid, { date: d })).status, 201, 'the second tutor is free');
  assert.equal((await ask(c.kid, { date: d })).status, 409);
  const one = await status(first.body.id);
  await assert.rejects(db.query(`INSERT INTO bookings (student_id, tutor_id, subject, topic, starts_at, status) VALUES ($1,$2,'cmath','num',$3,'paid')`, [c.id, one.tutor_id, one.starts_at]));
  await assert.rejects(db.query(`INSERT INTO bookings (student_id, tutor_id, subject, topic, starts_at, status) VALUES ($1,$2,'cmath','num',$3,'paid')`, [c.id, one.tutor_id, new Date(one.starts_at.getTime() + 6e5)]));
  await db.query(`UPDATE bookings SET hold_until = now() - interval '1 minute' WHERE status='held'`);
  assert.equal((await ask(c.kid, { date: d })).status, 201, 'an unpaid hold runs out');
});

test('the tutor hears nothing until the webhook confirms payment', async () => {
  const f = await family(), d = date(), mark = sent.length;
  const { body } = await ask(f.kid, { date: d });
  assert.equal(sent.at(-1).to, f.email);
  const url = `/api/bookings/${body.id}/approve`;
  assert.equal((await f.kid('POST', url, { acceptRules: true })).status, 403);
  assert.equal((await f.parent('POST', url, {})).status, 400);
  assert.equal((await f.parent('POST', url, { acceptRules: true, price: 1 })).status, 200);
  assert.equal(checkouts.at(-1).line_items[0].price_data.unit_amount, 200000);
  await f.parent('GET', '/live.html?paid=1');
  assert.equal(tutorMail(mark).length, 0);
  assert.equal((await status(body.id)).status, 'held');
  const session = paidFor(checkouts.at(-1), 'pi_told');
  await hook(session, 'evt_once');
  await hook(session, 'evt_once');
  assert.equal(tutorMail(mark).length, 1);
  assert.match(tutorMail(mark)[0].text, /Student: Kay/);
  assert.doesNotMatch(tutorMail(mark)[0].text, /example\.com/);
  assert.equal((await status(body.id)).status, 'paid');
});

test('confirm, link only inside the app, reminders, and no family details for the tutor', async () => {
  const f = await family(), d = date(), id = await booked(f, d);
  const mine = (await daniel('GET', '/api/tutor')).body.bookings.find(b => b.id === id);
  assert.ok(mine);
  assert.doesNotMatch(JSON.stringify((await daniel('GET', '/api/tutor')).body), /@/);
  assert.equal((await sam('POST', `/api/bookings/${id}/confirm`, { meetingUrl: 'https://meet.test/a' })).status, 404);
  assert.equal((await daniel('POST', `/api/bookings/${id}/confirm`, { meetingUrl: 'javascript:alert(1)' })).status, 400);
  const mark = sent.length;
  assert.equal((await daniel('POST', `/api/bookings/${id}/confirm`, { meetingUrl: 'https://meet.test/a' })).status, 200);
  const seen = (await f.kid('GET', '/api/bookings')).body.find(b => b.id === id);
  assert.equal(seen.meetingUrl, 'https://meet.test/a');
  assert.doesNotMatch(JSON.stringify(seen), /@/);
  const start = (await status(id)).starts_at.getTime();
  await sweep(start - 23 * HOUR); await sweep(start - 23 * HOUR);
  await sweep(start - HOUR / 2); await sweep(start - HOUR / 2);
  assert.equal(sent.slice(mark).filter(m => m.subject === 'Your live session is soon').length, 4);
  assert.ok(sent.slice(mark).every(m => !m.text.includes('meet.test')));
});

test('no answer: the other tutor is asked after 6 hours, then a full refund', async () => {
  const f = await family(), d = date(), id = await booked(f, d, { pi: 'pi_quiet' });
  const first = (await status(id)).tutor_id;
  await sweep(Date.now() + 7 * HOUR);
  assert.notEqual((await status(id)).tutor_id, first);
  assert.equal((await status(id)).status, 'paid');
  refundFails = true;
  await sweep(Date.now() + 13 * HOUR);
  assert.equal((await status(id)).status, 'unfilled');
  assert.equal(refunds.filter(r => r.payment_intent === 'pi_quiet').length, 0);
  refundFails = false;
  await sweep(Date.now() + 13 * HOUR); await sweep(Date.now() + 14 * HOUR);
  assert.deepEqual(refunds.filter(r => r.payment_intent === 'pi_quiet').map(r => r.amount), [200000], 'tried again, paid once');
});

test('decline passes it on; a second decline refunds', async () => {
  const f = await family(), id = await booked(f, date(), { pi: 'pi_no' });
  assert.equal((await daniel('POST', `/api/bookings/${id}/decline`, {})).status, 200);
  assert.equal((await daniel('POST', `/api/bookings/${id}/decline`, {})).status, 404);
  assert.equal((await sam('POST', `/api/bookings/${id}/decline`, {})).status, 200);
  assert.equal((await status(id)).status, 'unfilled');
  assert.equal(refunds.at(-1).payment_intent, 'pi_no');
});

test('family cancels: full refund early or unconfirmed, nothing late', async () => {
  const f = await family(), early = await booked(f, date(), { pi: 'pi_early' });
  assert.equal((await f.kid('POST', `/api/bookings/${early}/cancel`, {})).status, 403);
  assert.equal((await f.parent('POST', `/api/bookings/${early}/cancel`, {})).body.refunded, true);
  const late = await booked(f, date(), { pi: 'pi_late' });
  await daniel('POST', `/api/bookings/${late}/confirm`, { meetingUrl: 'https://meet.test/b' });
  await db.query(`UPDATE bookings SET starts_at = date_bin('30 minutes', now(), timestamptz '2000-01-01') + interval '5 hours' WHERE id=$1`, [late]);
  assert.equal((await f.parent('POST', `/api/bookings/${late}/cancel`, {})).body.refunded, false);
  assert.equal((await status(late)).status, 'late_cancel');
  assert.equal(refunds.filter(r => r.payment_intent === 'pi_late').length, 0);
});

test('pack of 4: one payment, then sessions from it, refunded a quarter at a time', async () => {
  const f = await family(), id = await booked(f, date(), { pi: 'pi_pack', pack: true });
  assert.equal(checkouts.at(-1).line_items[0].price_data.unit_amount, 720000);
  assert.equal((await status(id)).amount, 180000);
  const before = checkouts.length;
  const second = (await ask(f.kid, { date: date() })).body.id;
  assert.equal((await f.parent('POST', `/api/bookings/${second}/approve`, { acceptRules: true })).status, 200);
  assert.equal(checkouts.length, before, 'no second payment');
  assert.equal((await status(second)).status, 'paid');
  assert.equal((await f.parent('GET', '/api/live')).body.students[0].sessions.CSEC, 2);
  await f.parent('POST', `/api/bookings/${second}/cancel`, {});
  assert.deepEqual(refunds.filter(r => r.payment_intent === 'pi_pack').map(r => r.amount), [180000]);
});

test('tutor cancels: the family picks a new time or a refund', async () => {
  const f = await family(), id = await booked(f, date(), { pi: 'pi_tc' });
  await daniel('POST', `/api/bookings/${id}/confirm`, { meetingUrl: 'https://meet.test/c' });
  assert.equal((await daniel('POST', `/api/bookings/${id}/tutor-cancel`, {})).status, 200);
  assert.equal((await f.parent('POST', `/api/bookings/${id}/choose`, { choice: 'move', tutor: 'any', date: date(), time: '16:00' })).status, 200);
  assert.equal((await status(id)).status, 'paid');
  const t = (await daniel('GET', '/api/tutor')).body.bookings.some(b => b.id === id) ? daniel : sam;
  await t('POST', `/api/bookings/${id}/confirm`, { meetingUrl: 'https://meet.test/d' });
  await t('POST', `/api/bookings/${id}/tutor-cancel`, {});
  assert.equal((await f.parent('POST', `/api/bookings/${id}/choose`, { choice: 'refund' })).status, 200);
  assert.deepEqual(refunds.filter(r => r.payment_intent === 'pi_tc').map(r => r.amount), [200000]);
});

test('payment for a time that is gone is returned', async () => {
  const f = await family(), { body } = await ask(f.kid, { date: date() });
  await f.parent('POST', `/api/bookings/${body.id}/approve`, { acceptRules: true });
  const session = paidFor(checkouts.at(-1), 'pi_gone');
  await f.parent('POST', `/api/bookings/${body.id}/cancel`, {});
  await hook(session);
  assert.equal((await status(body.id)).status, 'cancelled');
  assert.deepEqual(refunds.filter(r => r.payment_intent === 'pi_gone').map(r => r.amount), [200000]);
});

test('a blocked time cannot be asked for, and one family cannot touch another booking', async () => {
  const d = date(), f = await family(), other = await family();
  for (const t of [daniel, sam]) await t('POST', '/api/tutor/blocks', { date: d, from: '15:00', to: '16:00' });
  assert.equal((await ask(f.kid, { date: d })).status, 409);
  assert.doesNotMatch(JSON.stringify((await f.kid('GET', `/api/slots?date=${d}&tutor=any`)).body), /15:30/);
  const { body } = await ask(f.kid, { date: d, time: '16:00' });
  assert.equal((await other.parent('POST', `/api/bookings/${body.id}/cancel`, {})).status, 404);
  assert.equal((await other.parent('POST', `/api/bookings/${body.id}/approve`, { acceptRules: true })).status, 404);
  assert.deepEqual((await other.parent('GET', '/api/bookings')).body, []);
});
