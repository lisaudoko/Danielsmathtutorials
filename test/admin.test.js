const test = require('node:test');
const assert = require('node:assert');
const { connect, migrate } = require('../server/db');
const { createApp } = require('../server/app');
const { totp } = require('../server/admin');
const { seedTutors, sendRefunds } = require('../server/live');

const ADMIN = 'owner@app.test', PASSWORD = 'a long admin passphrase';
let db, server, base, secret, admin;
const sent = [], refunds = [];
let refundError = null;
const stripe = {
  refunds: { create: async p => { if (refundError) throw Object.assign(new Error('no'), { code: refundError }); refunds.push(p); } },
  invoicePayments: { list: async q => ({ data: [{ payment: { payment_intent: 'pi_of_' + q.invoice } }] }) }
};

test.before(async () => {
  db = await connect();
  await migrate(db);
  await seedTutors(db, ['t@tutor.test']);
  await new Promise(done => {
    server = createApp({ db, secret: 'test', limitScale: 100, appUrl: 'http://app.test', stripe, adminEmail: ADMIN, mail: async m => sent.push(m) })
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
    return { status: r.status, body: await r.json().catch(() => null), cookies: r.headers.getSetCookie() };
  };
}
const step = () => Math.floor(Date.now() / 30000);
// Each code works once, so wind the record back before signing in again.
const freshCode = async () => { await db.query('UPDATE admins SET last_step=0'); return totp(secret, step()); };
const link = async b => { await b('POST', '/api/admin/link', { email: ADMIN }); return sent.at(-1).text.match(/admin\.html#(\S+)/)[1]; };
const login = (b, extra) => b('POST', '/api/admin/login', { email: ADMIN, password: PASSWORD, ...extra });

test('codes match the published test values', () => {
  assert.equal(totp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 1), '287082');
});

test('two-step sign-in: set up once, both steps needed, a code works once', async () => {
  const stranger = browser(), before = sent.length;
  await stranger('POST', '/api/admin/link', { email: 'someone@else.test' });
  assert.equal(sent.length, before);
  admin = browser();
  const token = await link(admin);
  const made = await admin('POST', '/api/admin/setup', { token, password: PASSWORD });
  secret = made.body.secret;
  assert.match(made.body.uri, /^otpauth:/);
  assert.equal((await login(browser(), { code: totp(secret, step()) })).status, 401, 'not usable until confirmed');
  assert.equal((await admin('POST', '/api/admin/setup/confirm', { token, code: '000000' === totp(secret, step()) ? '111111' : '000000' })).status, 401);
  const done = await admin('POST', '/api/admin/setup/confirm', { token, code: totp(secret, step()) });
  assert.equal(done.status, 200);
  assert.match(done.cookies.join(), /HttpOnly/i);
  assert.match(done.cookies.join(), /SameSite=Strict/i);
  assert.equal((await login(browser(), {})).status, 401, 'password alone');
  const code = await freshCode();
  assert.equal((await login(browser(), { code })).status, 200);
  assert.equal((await login(browser(), { code })).status, 401, 'same code again');
  // A link to the admin email is not enough to take over.
  const again = await link(stranger);
  const tried = await stranger('POST', '/api/admin/setup', { token: again, password: 'another long passphrase' });
  assert.equal(tried.status, 401);
  assert.equal(tried.body.secret, undefined);
});

test('no one else gets in, including a parent', async () => {
  const parent = browser();
  await parent('POST', '/api/signup', { email: 'p@example.com', password: PASSWORD, role: 'parent', over18: true, agree: true });
  await parent('POST', '/api/confirm', { token: sent.at(-1).text.match(/confirm\.html#(\S+)/)[1], password: PASSWORD });
  await parent('POST', '/api/students', { firstName: 'Kay', agree: true });
  for (const path of ['summary', 'accounts', 'payments', 'bookings', 'pay', 'ai', 'alerts', 'reports', 'audit']) {
    assert.equal((await parent('GET', '/api/admin/' + path)).status, 401, path);
    assert.equal((await admin('GET', '/api/admin/' + path)).status, 200, path);
  }
});

test('reports, alerts and accounts, and every action is recorded', async () => {
  const anyone = browser();
  assert.equal((await anyone('POST', '/api/report', { question: '2 + 2 = 5?', why: 'nonsense' })).status, 400);
  assert.equal((await anyone('POST', '/api/report', { question: '2 + 2 = 5?', why: 'answer', subject: 'cmath' })).status, 201);
  const [report] = (await admin('GET', '/api/admin/reports')).body;
  assert.equal(report.note, 'The answer looks wrong (cmath)');
  await admin('POST', `/api/admin/reports/${report.id}/done`, {});
  await db.query(`INSERT INTO alerts (student_id, kind) SELECT id, 'danger' FROM students LIMIT 1`);
  const [alert] = (await admin('GET', '/api/admin/alerts')).body;
  assert.equal(alert.student, 'Kay');
  await admin('POST', `/api/admin/alerts/${alert.id}/done`, {});
  assert.deepEqual((await admin('GET', '/api/admin/summary')).body.alerts, 0);
  assert.equal((await admin('GET', '/api/admin/accounts?q=p@ex')).body[0].students[0].firstName, 'Kay');
  const log = (await admin('GET', '/api/admin/audit')).body.map(a => a.action);
  for (const action of ['signed in', 'failed sign-in', `POST /alerts/${alert.id}/done`, 'GET /accounts']) assert.ok(log.includes(action), action);
});

test('refunds cannot exceed what was paid', async () => {
  const [s] = await db.query('SELECT id, account_id FROM students LIMIT 1');
  const pay = async (ref, kind) => (await db.query(`INSERT INTO payments (account_id, student_id, stripe_event_id, kind, amount, currency, status, ref)
    VALUES ($1,$2,$3,$4,150000,'jmd','paid',$3) RETURNING id`, [s.account_id, s.id, ref, kind]))[0].id;
  const id = await pay('pi_1', 'pack_50'), url = `/api/admin/payments/${id}/refund`;
  assert.equal((await admin('POST', url, { amount: 150001 })).status, 409);
  assert.equal((await admin('POST', url, { amount: -5 })).status, 409);
  assert.equal((await admin('POST', url, { amount: 50000 })).status, 200);
  assert.equal((await admin('POST', url, {})).body.amount, 100000);
  assert.equal((await admin('POST', url, {})).status, 409);
  assert.deepEqual(refunds.map(r => r.amount), [50000, 100000]);
  await admin('POST', `/api/admin/payments/${await pay('in_9', 'premium_month')}/refund`, {});
  assert.equal(refunds.at(-1).payment_intent, 'pi_of_in_9');
  refundError = 'charge_already_refunded';
  await admin('POST', `/api/admin/payments/${await pay('pi_2', 'pack_50')}/refund`, {});
  refundError = null;
  const count = refunds.length;
  await sendRefunds(db, stripe);
  assert.equal(refunds.length, count, 'not tried again');
  assert.equal((await admin('GET', '/api/admin/summary')).body.refundsFailed, 1);
});

test('tutor pay by month, a tutor report, and a booking refund', async () => {
  const [s] = await db.query('SELECT id, account_id FROM students LIMIT 1');
  const [tutor] = await db.query('SELECT id FROM tutors');
  const [p] = await db.query(`INSERT INTO payments (account_id, student_id, stripe_event_id, kind, amount, currency, status, ref)
    VALUES ($1,$2,'pi_live','live_pack',720000,'jmd','paid','pi_live') RETURNING id`, [s.account_id, s.id]);
  const book = async (at, status, reported = null) => (await db.query(`INSERT INTO bookings
    (student_id, tutor_id, subject, level, topic, starts_at, status, payment_id, amount, tutor_pay, reported_at)
    VALUES ($1,$2,'cmath','CSEC','num',$3,$4,$5,180000,140000,$6) RETURNING id`, [s.id, tutor.id, at, status, p.id, reported]))[0].id;
  await book('2026-11-03T20:00:00Z', 'done');
  await book('2026-11-04T20:00:00Z', 'no_show');
  await book('2026-11-05T20:00:00Z', 'cancelled');
  const disputed = await book('2026-11-06T20:00:00Z', 'done', new Date());
  await book('2026-12-01T03:00:00Z', 'late_cancel'); // still 30 November in Jamaica
  const owed = async () => (await admin('GET', '/api/admin/pay?month=2026-11')).body.tutors[0];
  assert.deepEqual([(await owed()).sessions, (await owed()).owed], [3, 420000]);
  await admin('POST', `/api/admin/bookings/${disputed}/resolve`, { outcome: 'happened' });
  assert.equal((await owed()).sessions, 4);
  assert.equal((await admin('POST', `/api/admin/bookings/${disputed}/refund`, {})).status, 200);
  assert.equal((await admin('POST', `/api/admin/bookings/${disputed}/refund`, {})).status, 409);
  assert.equal(refunds.at(-1).amount, 180000);
  assert.equal((await owed()).sessions, 4, 'refunding a finished session does not dock the tutor');
});
