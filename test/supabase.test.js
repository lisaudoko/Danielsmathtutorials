const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const { build } = require('../supabase/build');

// Runs the one-file build in Node, with a stand-in for Supabase's Deno object.
// Supabase refuses to deploy a file that imports these.
test('the Supabase file imports nothing Supabase lacks', () => {
  const imports = build().split('\n').filter(l => l.startsWith('import '));
  assert.ok(imports.length > 5);
  for (const l of imports) assert.doesNotMatch(l, /node:vm|pglite/);
});

test('the one-file Supabase build starts and answers under the function name', async t => {
  const dir = path.join(__dirname, '..', 'supabase', 'dist');
  const file = path.join(dir, `test-${process.pid}.mjs`), stub = path.join(dir, `stub-${process.pid}.mjs`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, build({ npm: false }));
  fs.writeFileSync(stub, 'globalThis.Deno = { env: { get: k => process.env[k] } };');
  const port = 39000 + process.pid % 1000;
  const child = spawn(process.execPath, ['--import', pathToFileURL(stub).href, file],
    { env: { ...process.env, ACKEE_LOCAL: 'yes', ACKEE_CRON_KEY: 'tick', PORT: String(port) } });
  let log = '';
  child.stderr.on('data', d => { log += d; });
  t.after(() => { child.kill(); fs.rmSync(file, { force: true }); fs.rmSync(stub, { force: true }); });

  const url = `http://localhost:${port}/ackee-prep`;
  let me;
  for (let i = 0; i < 200 && !me && child.exitCode === null; i++) {
    me = await fetch(url + '/api/me').catch(() => null);
    if (!me) await new Promise(r => setTimeout(r, 200));
  }
  assert.ok(me, 'did not start: ' + log);
  assert.deepEqual(await me.json(), { signedIn: false });
  assert.match(await (await fetch(url + '/api/premium.js')).text(), /^const PREM=/);
  assert.equal((await fetch(url + '/api/plans')).status, 200);
  assert.equal((await fetch(url + '/cron', { headers: { 'x-cron-key': 'tick' } })).status, 200);
  assert.equal((await fetch(url + '/cron')).status, 404);
  assert.equal((await fetch(url + '/index.html')).status, 404);

  const forgot = async ip => (await fetch(url + '/api/password/forgot', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://danielsmathtutorials.com', 'cf-connecting-ip': ip },
    body: JSON.stringify({ email: 'nobody@example.invalid' }) })).status;
  const tries = [];
  for (let i = 0; i < 9; i++) tries.push(await forgot('203.0.113.7'));
  assert.deepEqual(tries.slice(-2), [202, 429], 'one caller is limited');
  assert.equal(await forgot('203.0.113.8'), 202, 'another caller is not');
});
