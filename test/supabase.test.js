// The one-file Supabase build, run in Node with a stand-in for Supabase's Deno object.
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), { spawn } = require('child_process'), { pathToFileURL } = require('url');
const { bundle, website } = require('../supabase/build.js');

(async () => {
  for (const l of bundle().split('\n').filter(l => l.startsWith('import '))) assert.doesNotMatch(l, /node:vm|pglite/);
  const dir = path.join(__dirname, '..', 'dist', 'test');
  fs.mkdirSync(dir, { recursive: true });
  website(path.join(dir, 'pep'), 'a-test-key');
  assert.match(fs.readFileSync(path.join(dir, 'pep', 'sw.js'), 'utf8'), /FILES=\["\.\/",/);
  fs.writeFileSync(path.join(dir, 'fn.mjs'), bundle({ npm: false }));
  fs.writeFileSync(path.join(dir, 'stub.mjs'), 'globalThis.Deno = { env: { get: k => process.env[k] } };');
  const port = 39000 + process.pid % 900;
  const child = spawn(process.execPath, ['--import', pathToFileURL(path.join(dir, 'stub.mjs')).href, path.join(dir, 'fn.mjs')],
    { env: { ...process.env, DATABASE_URL: '', PEP_LOCAL: 'yes', PEP_CRON_KEY: 'tick', PORT: String(port) } });
  let log = '';
  child.stderr.on('data', d => { log += d; });
  try {
    const url = `http://localhost:${port}/pep`;
    let me;
    for (let i = 0; i < 300 && !me && child.exitCode === null; i++) {
      me = await fetch(url + '/api/me').catch(() => null);
      if (!me) await new Promise(r => setTimeout(r, 200));
    }
    assert.ok(me, 'did not start: ' + log);
    assert.deepEqual(await me.json(), { role: null });
    const signup = await fetch(url + '/api/signup', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://danielsmathtutorials.com' },
      body: JSON.stringify({ email: 'p@example.com', name: 'Pat', password: 'a long password', consent: true }) });
    assert.equal(signup.status, 200, log);
    const foreign = await fetch(url + '/api/logout', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://other.example' }, body: '{}' });
    assert.equal(foreign.status, 403);
    assert.equal((await fetch(url + '/cron', { headers: { 'x-cron-key': 'tick' } })).status, 200, log);
    assert.equal((await fetch(url + '/cron')).status, 404);
    const forgot = async (ip, n) => (await fetch(url + '/api/forgot', { method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://danielsmathtutorials.com', 'cf-connecting-ip': ip },
      body: JSON.stringify({ email: `nobody${n}@example.invalid` }) })).status;
    const tries = [];
    for (let i = 0; i < 9; i++) tries.push(await forgot('203.0.113.7', i));
    assert.deepEqual(tries.slice(-2), [200, 429], 'one caller is limited');
    assert.equal(await forgot('203.0.113.8', 99), 200, 'another caller is not');
    console.log('ok  the one-file Supabase build starts and answers under the function name');
  } finally {
    child.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch(e => { console.error(e); process.exit(1); });
