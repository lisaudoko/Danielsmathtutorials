const test = require('node:test');
const assert = require('node:assert');
const { connect, migrate } = require('../server/db');
const { createApp } = require('../server/app');

// The website is at one address and the server at another.
test('only the website address may call the server from a browser', async t => {
  const db = await connect({});
  await migrate(db);
  const app = createApp({ db, mail: async () => {}, secret: 's', appUrl: 'https://site.example/ackeeprep', cookieDomain: 'site.example' });
  const server = app.listen(0);
  t.after(() => server.close());
  const url = `http://localhost:${server.address().port}`;

  const ask = await fetch(url + '/api/progress', { method: 'OPTIONS', headers: { Origin: 'https://site.example' } });
  assert.equal(ask.status, 204);
  assert.equal(ask.headers.get('access-control-allow-origin'), 'https://site.example');
  assert.equal(ask.headers.get('access-control-allow-credentials'), 'true');

  const me = await fetch(url + '/api/me', { headers: { Origin: 'https://site.example' } });
  assert.equal(me.headers.get('access-control-allow-origin'), 'https://site.example');
  assert.ok(me.headers.getSetCookie().some(c => c.startsWith('ap_who=;') && c.includes('Domain=site.example')));
  assert.ok(me.headers.getSetCookie().some(c => c.startsWith('ap_session=;') && !c.includes('Domain=')));

  const other = await fetch(url + '/api/me', { headers: { Origin: 'https://other.example' } });
  assert.equal(other.headers.get('access-control-allow-origin'), null);
  const post = await fetch(url + '/api/logout', { method: 'POST', headers: { Origin: 'https://other.example', 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(post.status, 403);

  // The server's own address shows no app pages.
  const home = await fetch(url + '/');
  assert.equal(home.status, 200);
  assert.match(await home.text(), /href="https:\/\/site\.example\/ackeeprep\/"/);
  for (const page of ['/index.html', '/app.js', '/bank.js', '/admin.html', '//other.example']) {
    const r = await fetch(url + page, { redirect: 'manual' });
    assert.equal(r.status, 302, page);
    assert.equal(r.headers.get('location'), 'https://site.example/ackeeprep' + page);
  }
});
