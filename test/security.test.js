// Attacks tried against the app. Each test passes only if the attack fails.
const test = require('node:test');
const assert = require('node:assert');
const Stripe = require('stripe');
const { connect, migrate } = require('../server/db');
const { createApp } = require('../server/app');

const SECRET = 'whsec_test', PASSWORD = 'correct horse battery', ADMIN = 'owner@app.test';
const real = new Stripe('sk_test_not_real');
let db, server, base, cancelFails = false;
const sent = [], cancelled = [];
const stripe = {
  webhooks: real.webhooks,
  paymentIntents: { retrieve: async () => ({}) },
  refunds: { create: async () => ({}) },
  subscriptions: { cancel: async id => { if (cancelFails) throw new Error('down'); cancelled.push(id); } }
};
// A Claude stand-in that fails at once: enough to reach the safety path.
const claude = { beta: { messages: { stream: () => { throw new Error('down'); } } } };

test.before(async () => {
  db = await connect();
  await migrate(db);
  await new Promise(done => {
    // limitScale 1: the real limits.
    server = createApp({ db, secret: 'test', appUrl: 'http://app.test', stripe, webhookSecret: SECRET, claude, adminEmail: ADMIN,
      production: true, mail: async m => sent.push(m) }).listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; done(); });
  });
});
test.after(async () => { server.close(); await db.close(); });

let ips = 0;
const newIp = () => `10.0.${Math.floor(++ips / 250)}.${ips % 250}`;
function browser(ip = newIp()) {
  const jar = {};
  return async (method, url, body) => {
    const r = await fetch(base + url, {
      method,
      headers: { 'X-Forwarded-For': ip, ...(body && { 'Content-Type': 'application/json' }), Cookie: Object.entries(jar).map(x => x.join('=')).join('; ') },
      body: body && JSON.stringify(body)
    });
    for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); jar[k] = v; }
    const text = await r.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* a page */ }
    return { status: r.status, body: json, text, headers: r.headers };
  };
}
const linkIn = () => sent.filter(m => m.text.includes('confirm.html#')).at(-1).text.match(/confirm\.html#(\S+)/)[1];
let n = 0;
async function family(email = `s${++n}@example.com`) {
  const parent = browser();
  await parent('POST', '/api/signup', { email, password: PASSWORD, role: 'parent', over18: true, agree: true });
  // Secure cookies are not sent back over plain http by a real browser; this stand-in keeps them.
  assert.equal((await parent('POST', '/api/confirm', { token: linkIn(), password: PASSWORD })).status, 200);
  const made = (await parent('POST', '/api/students', { firstName: 'Kay', agree: true })).body;
  const kid = browser();
  await kid('POST', '/api/login', { code: made.code });
  const [{ account_id }] = await db.query('SELECT account_id FROM students WHERE id=$1', [made.id]);
  return { parent, kid, id: made.id, account: account_id, email };
}
async function hook(type, object, id) {
  const payload = JSON.stringify({ id, type, data: { object } });
  return (await fetch(base + '/api/stripe/webhook', {
    method: 'POST', headers: { 'stripe-signature': real.webhooks.generateTestHeaderString({ payload, secret: SECRET }) }, body: payload
  })).status;
}

test('a webhook sent many times at once counts once', async () => {
  const f = await family();
  const session = { mode: 'payment', payment_status: 'paid', payment_intent: 'pi_race', amount_total: 35000, currency: 'jmd',
    metadata: { accountId: String(f.account), studentId: String(f.id), product: 'pack_25' } };
  await Promise.all(Array.from({ length: 8 }, () => hook('checkout.session.completed', session, 'evt_race')));
  assert.equal((await f.kid('GET', '/api/me')).body.cred.paid, 25);
});

test('the browser cannot give itself questions or Premium', async () => {
  const f = await family();
  await f.kid('PUT', '/api/progress', { studentId: f.id, upd: Date.now(), json: JSON.stringify({ v: 1, plan: 'premium', cred: { free: 999, paid: 999 } }) });
  const me = (await f.kid('GET', '/api/me')).body;
  assert.deepEqual([me.plan, me.cred.free, me.cred.paid], ['free', 5, 0]);
  assert.doesNotMatch((await f.kid('GET', '/api/progress')).body.json, /premium|999/);
});

test('files that are not for the public are not served', async () => {
  for (const path of ['/prem.js', '/dump.json', '/server/premium/prem.js', '/..%2fserver%2fpremium%2fprem.js', '/.env'])
    assert.equal((await browser()('GET', path)).status, 404, path);
});

test('security headers are sent', async () => {
  const h = (await browser()('GET', '/')).headers;
  assert.match(h.get('content-security-policy') || '', /script-src 'self'/);
  assert.match(h.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.ok(h.get('strict-transport-security'));
});

test('a stranger guessing passwords cannot lock a parent out', async () => {
  const f = await family();
  const stranger = browser();
  for (let i = 0; i < 30; i++) await stranger('POST', '/api/login', { email: f.email, password: 'wrong guess here' });
  assert.equal((await browser()('POST', '/api/login', { email: f.email, password: PASSWORD })).status, 200);
});

test('a stranger cannot lock the admin out', async () => {
  const stranger = browser();
  for (let i = 0; i < 30; i++) await stranger('POST', '/api/admin/login', { email: ADMIN, password: 'x', code: '000000' });
  assert.equal((await browser()('POST', '/api/admin/login', { email: ADMIN, password: 'x', code: '000000' })).status, 401, 'another address is not blocked');
});

test('one person cannot fill the inbox of another with sign-up emails', async () => {
  const before = sent.length;
  for (let i = 0; i < 12; i++) await browser()('POST', '/api/signup', { email: 'victim@example.com', password: PASSWORD, role: 'parent', over18: true, agree: true });
  assert.ok(sent.length - before <= 5, `${sent.length - before} emails`);
});

test('repeating a worrying message does not flood the admin with alerts', async () => {
  const f = await family();
  const before = sent.filter(m => m.to === ADMIN).length;
  let last;
  for (let i = 0; i < 6; i++) last = await f.kid('POST', '/api/ask', { messages: [{ role: 'user', content: 'i want to kill myself' }] });
  assert.match(last.text, /888-/, 'help is shown every time');
  assert.equal(sent.filter(m => m.to === ADMIN).length - before, 3);
});

test('one account cannot keep taking tutor times without paying', async () => {
  const f = await family();
  await db.query(`INSERT INTO subscriptions (account_id, student_id, plan, status, ends_at) VALUES ($1,$2,'season','active', now() + interval '90 days')`, [f.account, f.id]);
  const statuses = [];
  for (let i = 0; i < 14; i++) {
    const r = await f.kid('POST', '/api/bookings', { subject: 'cmath', topic: 'num', tutor: 'any', date: '2000-01-01', time: '15:00' });
    statuses.push(r.status);
  }
  assert.equal(statuses.at(-1), 429);
});

test('the database will not refund one booking twice', async () => {
  const f = await family();
  const [p] = await db.query(`INSERT INTO payments (account_id, stripe_event_id, kind, amount, currency, status, ref) VALUES ($1,'e_d','live_single',200000,'jmd','paid','pi_d') RETURNING id`, [f.account]);
  const [b] = await db.query(`INSERT INTO bookings (student_id, subject, topic, starts_at, status, payment_id) VALUES ($1,'cmath','num','2030-01-07T20:00:00Z','done',$2) RETURNING id`, [f.id, p.id]);
  const owe = () => db.query('INSERT INTO refunds (payment_id, booking_id, amount) VALUES ($1,$2,200000)', [p.id, b.id]);
  await owe();
  await assert.rejects(owe());
});

test('deleting an account: needs the password, stops billing, and removes the children', async () => {
  const f = await family(), other = await family();
  await db.query(`INSERT INTO subscriptions (account_id, student_id, plan, status, ends_at, stripe_id) VALUES ($1,$2,'month','active', now() + interval '20 days','sub_del')`, [f.account, f.id]);
  await db.query(`INSERT INTO alerts (student_id, kind) VALUES ($1,'danger')`, [f.id]);
  await db.query(`INSERT INTO payments (account_id, student_id, stripe_event_id, kind, amount, currency, status, ref) VALUES ($1,$2,'e_k','pack_25',35000,'jmd','paid','pi_k')`, [f.account, f.id]);
  const url = '/api/account/delete';
  assert.equal((await f.kid('POST', url, { password: PASSWORD, sure: true })).status, 403, 'a child cannot');
  assert.equal((await f.parent('POST', url, { password: 'wrong password!', sure: true })).status, 401);
  cancelFails = true;
  assert.equal((await f.parent('POST', url, { password: PASSWORD, sure: true })).status, 502, 'nothing is deleted if billing cannot be stopped');
  cancelFails = false;
  assert.equal((await f.parent('POST', url, { password: PASSWORD, sure: true })).status, 200);
  assert.deepEqual(cancelled, ['sub_del']);
  assert.equal((await f.kid('GET', '/api/me')).body.signedIn, false);
  for (const [table, column, id] of [['accounts', 'id', f.account], ['students', 'account_id', f.account], ['credits', 'student_id', f.id], ['subscriptions', 'account_id', f.account]])
    assert.equal((await db.query(`SELECT 1 FROM ${table} WHERE ${column}=$1`, [id])).length, 0, table);
  const [money] = await db.query(`SELECT account_id, student_id FROM payments WHERE ref='pi_k'`);
  assert.deepEqual([money.account_id, money.student_id], [null, null], 'the payment record stays, unlinked');
  assert.equal((await db.query(`SELECT 1 FROM alerts WHERE student_id IS NULL`)).length >= 1, true, 'the safety record stays');
  assert.equal((await other.kid('GET', '/api/me')).body.signedIn, true);

  // Signing up again does not bring new free questions.
  const again = await family(f.email);
  assert.equal((await again.kid('GET', '/api/me')).body.cred.free, 0);
});

test('an account with a paid session ahead is not deleted', async () => {
  const f = await family();
  await db.query(`INSERT INTO bookings (student_id, subject, topic, starts_at, status) VALUES ($1,'cmath','num','2030-01-08T20:00:00Z','paid')`, [f.id]);
  assert.equal((await f.parent('POST', '/api/account/delete', { password: PASSWORD, sure: true })).status, 409);
});

test('unknown pages show the not-found page', async () => {
  const r = await browser()('GET', '/nothing-here');
  assert.equal(r.status, 404);
  assert.match(r.text, /Page not found/);
});

test('a backup restores everything into an empty database, and only with the key', async () => {
  const { makeBackup, restoreBackup, dailyBackup, TABLES, SKIPPED } = require('../server/backup');
  const all = (await db.query("SELECT table_name AS t FROM information_schema.tables WHERE table_schema='ackeeprep'")).map(r => r.t).sort();
  assert.deepEqual([...TABLES, ...SKIPPED].sort(), all, 'a new table must be added to the backup');
  await db.query("UPDATE tutors SET subjects = '{cmath,cbio}'");
  const file = await makeBackup(db, 'a long backup phrase for tests');
  assert.doesNotMatch(file.toString('latin1'), /example\.com/);
  const copy = await connect();
  await migrate(copy);
  await assert.rejects(restoreBackup(copy, 'the wrong phrase', file));
  await restoreBackup(copy, 'a long backup phrase for tests', file);
  for (const table of TABLES) {
    const q = `SELECT count(*)::int AS n FROM ${table}`;
    assert.equal((await copy.query(q))[0].n, (await db.query(q))[0].n, table);
  }
  await copy.query("INSERT INTO accounts (email, password_hash, role) VALUES ('after@example.com','x','parent')"); // numbering carried on
  await assert.rejects(restoreBackup(copy, 'a long backup phrase for tests', file), /already has accounts/);
  await copy.close();
  const before = sent.length, args = { db, secret: 'a long backup phrase for tests', mail: async m => sent.push(m), to: ADMIN };
  assert.equal(await dailyBackup(args), true);
  assert.equal(await dailyBackup(args), false, 'once a day');
  assert.equal(sent.length, before + 1);
  assert.ok(sent.at(-1).attachments[0].content.length > 100);
});
