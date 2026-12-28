const test = require('node:test');
const assert = require('node:assert');
const { connect, migrate } = require('../server/db');
const { createApp } = require('../server/app');

let db, server, base;
const sent = [];

test.before(async () => {
  db = await connect();
  await migrate(db);
  await migrate(db); // running it twice must be safe
  await new Promise(done => {
    server = createApp({ db, secret: 'test', limitScale: 20, appUrl: 'http://app.test', mail: async m => sent.push(m) })
      .listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; done(); });
  });
});
test.after(async () => { server.close(); await db.close(); });

// A browser with its own cookies.
function browser() {
  const jar = {};
  const go = async (method, url, body, headers = {}) => {
    const r = await fetch(base + url, {
      method,
      headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), Cookie: Object.entries(jar).map(x => x.join('=')).join('; '), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    for (const c of r.headers.getSetCookie()) {
      const [k, v] = c.split(';')[0].split('=');
      if (v) jar[k] = v; else delete jar[k];
    }
    return { status: r.status, body: await r.json().catch(() => null), cookies: r.headers.getSetCookie() };
  };
  return { jar, get: u => go('GET', u), post: (u, b = {}, h) => go('POST', u, b, h), put: (u, b) => go('PUT', u, b) };
}

const PASSWORD = 'correct horse battery';
const linkToken = () => sent.at(-1).text.match(/confirm\.html#(\S+)/)[1];
async function parent(email) {
  const b = browser();
  assert.equal((await b.post('/api/signup', { email, password: PASSWORD, role: 'parent', over18: true, agree: true })).status, 202);
  assert.equal((await b.post('/api/confirm', { token: linkToken(), password: PASSWORD })).status, 200);
  return b;
}
async function child(p, firstName) {
  const made = (await p.post('/api/students', { firstName, agree: true })).body;
  const b = browser();
  assert.equal((await b.post('/api/login', { code: made.code.toLowerCase() })).status, 200);
  return { b, ...made };
}
const work = (id, name) => ({ studentId: id, upd: Date.now(), json: JSON.stringify({ v: 1, name, plan: 'premium', cred: { paid: 999 } }) });

test('an email must be confirmed, with the password, before sign-in', async () => {
  const b = browser(), email = 'new@example.com';
  await b.post('/api/signup', { email, password: PASSWORD, role: 'parent', over18: true, agree: true });
  assert.equal((await b.post('/api/login', { email, password: PASSWORD })).status, 403);
  const token = linkToken();
  assert.equal((await b.post('/api/confirm', { token, password: 'wrong password!' })).status, 401);
  assert.equal((await b.post('/api/confirm', { token, password: PASSWORD })).status, 200);
  assert.equal((await b.post('/api/confirm', { token, password: PASSWORD })).status, 400, 'link works once');
  assert.equal((await browser().post('/api/login', { email, password: 'wrong password!' })).status, 401);
  const ok = await browser().post('/api/login', { email: 'NEW@example.com ', password: PASSWORD });
  assert.equal(ok.status, 200);
  assert.match(ok.cookies.find(c => c.startsWith('ap_session=')), /HttpOnly/);
});

test('signing up again does not change or reveal a confirmed account', async () => {
  await parent('taken@example.com');
  const r = await browser().post('/api/signup', { email: 'taken@example.com', password: 'another password', role: 'parent', over18: true, agree: true });
  assert.equal(r.status, 202);
  assert.doesNotMatch(sent.at(-1).text, /confirm\.html/);
  assert.equal((await browser().post('/api/login', { email: 'taken@example.com', password: PASSWORD })).status, 200);
});

test('sign-up needs an adult and agreement; sign-out ends the session', async () => {
  const base_ = { email: 'kid@example.com', password: PASSWORD, role: 'parent', agree: true };
  assert.equal((await browser().post('/api/signup', base_)).status, 400);
  const p = await parent('out@example.com');
  const old = p.jar.ap_session;
  await p.post('/api/logout');
  p.jar.ap_session = old;
  assert.equal((await p.get('/api/students')).status, 401);
});

test('a student saves and loads progress; plan and question counts are dropped', async () => {
  const kid = await child(await parent('save@example.com'), 'Kay');
  assert.deepEqual((await kid.b.get('/api/progress')).body, { exists: false });
  const first = work(kid.id, 'Kay');
  assert.equal((await kid.b.put('/api/progress', first)).status, 200);
  await kid.b.put('/api/progress', { ...work(kid.id, 'Stale'), upd: first.upd - 1000 });
  const got = JSON.parse((await kid.b.get('/api/progress')).body.json);
  assert.deepEqual(got, { v: 1, name: 'Kay' });
});

test('an adult student can sign up and save progress', async () => {
  const b = browser();
  await b.post('/api/signup', { email: 'adult@example.com', password: PASSWORD, role: 'adult_student', firstName: 'Ash', over18: true, agree: true });
  await b.post('/api/confirm', { token: linkToken(), password: PASSWORD });
  const me = (await b.get('/api/me')).body;
  assert.equal(me.firstName, 'Ash');
  assert.equal((await b.put('/api/progress', work(me.studentId, 'Ash'))).status, 200);
  assert.equal((await b.get('/api/students')).status, 403);
});

test('one family cannot read or change another family’s data', async () => {
  const p1 = await parent('one@example.com'), p2 = await parent('two@example.com');
  const a = await child(p1, 'Ann'), z = await child(p2, 'Zed');
  await a.b.put('/api/progress', work(a.id, 'Ann secret'));

  assert.deepEqual((await p2.get('/api/students')).body.map(s => s.firstName), ['Zed']);
  assert.equal((await p2.post(`/api/students/${a.id}/code`)).status, 404);
  assert.equal((await a.b.get('/api/progress')).status, 200, 'Ann is still signed in');

  assert.deepEqual((await z.b.get(`/api/progress?studentId=${a.id}`)).body, { exists: false });
  assert.equal((await z.b.put('/api/progress', work(a.id, 'overwrite'))).status, 409);
  assert.match((await a.b.get('/api/progress')).body.json, /Ann secret/);

  // Changing the readable cookie gives nothing.
  z.b.jar.ap_who = String(a.id);
  assert.deepEqual((await z.b.get('/api/progress')).body, { exists: false });
  assert.equal((await p2.get('/api/progress')).status, 403);
  assert.equal((await browser().get('/api/progress')).status, 401);
});

test('a new login code signs the student out and stops the old code', async () => {
  const p = await parent('code@example.com');
  const kid = await child(p, 'Cy');
  const next = (await p.post(`/api/students/${kid.id}/code`)).body;
  assert.equal((await kid.b.get('/api/progress')).status, 401);
  assert.equal((await browser().post('/api/login', { code: kid.code })).status, 401);
  assert.equal((await browser().post('/api/login', { code: next.code })).status, 200);
});

test('requests from other sites are refused, and server files are not served', async () => {
  assert.equal((await browser().post('/api/logout', {}, { Origin: 'https://evil.example' })).status, 403);
  for (const u of ['/server/app.js', '/.env', '/package.json', '/..%2fserver%2fapp.js'])
    assert.notEqual((await fetch(base + u)).status, 200, u);
});

test('guessing is slowed down', async () => {
  let last;
  for (let i = 0; i < 405; i++) last = await browser().post('/api/login', { code: 'AAAAA-AAAAA' });
  assert.equal(last.status, 429);
});

test('every table is locked against direct web API access', async () => {
  assert.ok((await db.query("SELECT 1 FROM pg_class WHERE relkind='r' AND relnamespace='ackeeprep'::regnamespace")).length > 15);
  const open = await db.query("SELECT relname FROM pg_class WHERE relkind='r' AND relnamespace='ackeeprep'::regnamespace AND NOT relrowsecurity");
  assert.deepEqual(open, []);
});
