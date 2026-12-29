const test = require('node:test');
const assert = require('node:assert');
const { connect, migrate } = require('../server/db');
const { createApp } = require('../server/app');

const OLD = 'correct horse battery', NEW = 'a brand new password';
let db, server, base;
const sent = [];

test.before(async () => {
  db = await connect();
  await migrate(db);
  await new Promise(done => {
    server = createApp({ db, secret: 'test', limitScale: 50, appUrl: 'http://app.test', mail: async m => sent.push(m) })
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
const link = page => sent.at(-1).text.match(new RegExp(page + '\\.html#(\\S+)'))[1];
const signup = (b, email, role = 'parent') => b('POST', '/api/signup', { email, password: OLD, role, firstName: 'Sam', over18: true, agree: true });
async function account(email, role) {
  const b = browser();
  await signup(b, email, role);
  await b('POST', '/api/confirm', { token: link('confirm'), password: OLD });
  return b;
}
const forgot = email => browser()('POST', '/api/password/forgot', { email });
const reset = (token, password, b = browser()) => b('POST', '/api/password/reset', { token, password });
const signIn = (email, password) => browser()('POST', '/api/login', { email, password });

test('a new password works, the old one stops, and other devices are signed out', async () => {
  const phone = await account('p@example.com');
  assert.equal((await forgot(' P@Example.com ')).status, 202);
  assert.equal(sent.at(-1).to, 'p@example.com');
  const token = link('reset');
  assert.equal((await reset(token, 'short')).status, 400);
  const laptop = browser();
  assert.equal((await reset(token, NEW, laptop)).body.role, 'parent');
  assert.equal((await laptop('GET', '/api/students')).status, 200, 'signed in');
  assert.equal((await phone('GET', '/api/students')).status, 401);
  assert.equal((await signIn('p@example.com', OLD)).status, 401);
  assert.equal((await signIn('p@example.com', NEW)).status, 200);
  assert.match(sent.at(-1).subject, /password was changed/i);
  assert.equal((await reset(token, 'another password here')).status, 400, 'once only');
});

test('nobody can tell which emails have accounts, and only listed accounts get a link', async () => {
  const before = sent.length;
  const none = await forgot('nobody@example.com');
  assert.equal(sent.length, before);
  await signup(browser(), 'waiting@example.com');
  const waiting = await forgot('waiting@example.com');
  assert.doesNotMatch(sent.at(-1).text, /reset\.html#/);
  await account('known@example.com');
  const known = await forgot('known@example.com');
  assert.deepEqual([none.status, none.body], [known.status, known.body]);
  assert.deepEqual([waiting.status, waiting.body], [known.status, known.body]);
});

test('links do one job only, and run out', async () => {
  await signup(browser(), 'new@example.com');
  assert.equal((await reset(link('confirm'), NEW)).status, 400, 'a confirm link cannot set a password');
  await account('late@example.com');
  await forgot('late@example.com');
  const token = link('reset');
  assert.equal((await browser()('POST', '/api/confirm', { token, password: OLD })).status, 400);
  await db.query("UPDATE email_tokens SET expires_at = now() - interval '1 minute' WHERE purpose='reset'");
  assert.equal((await reset(token, NEW)).status, 400);
});

test('an adult student can reset too, and keeps their progress', async () => {
  const b = await account('adult@example.com', 'adult_student');
  const { studentId } = (await b('GET', '/api/me')).body;
  await forgot('adult@example.com');
  const after = browser();
  assert.equal((await reset(link('reset'), NEW, after)).body.role, 'adult_student');
  assert.equal((await after('GET', '/api/me')).body.studentId, studentId);
});

test('reset emails cannot be used to flood an inbox', async () => {
  await db.query('DELETE FROM rate_limits'); // count from zero, not from the tests above
  const strict = createApp({ db, secret: 'test', appUrl: 'http://app.test', mail: async m => sent.push(m) }).listen(0);
  await new Promise(done => strict.once('listening', done));
  const before = sent.length;
  for (let i = 0; i < 8; i++) await fetch(`http://127.0.0.1:${strict.address().port}/api/password/forgot`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'known@example.com' }) });
  strict.close();
  assert.equal(sent.length - before, 3);
});
