const test = require('node:test');
const assert = require('node:assert');
const { connect, migrate } = require('../server/db');
const { createApp } = require('../server/app');

test('the website host can pass on who is asking, but only with the key', async t => {
  const db = await connect({});
  await migrate(db);
  const app = createApp({ db, mail: async () => {}, secret: 's', appUrl: 'https://site.example/ackeeprep', relayKey: 'the-right-key' });
  const server = app.listen(0);
  t.after(() => server.close());
  const ask = async (key, ip) => (await fetch(`http://localhost:${server.address().port}/api/report`, { method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Relay-Key': key, 'X-Relay-IP': ip }, body: '{}' })).status;

  for (let i = 0; i < 20; i++) assert.equal(await ask('the-right-key', '203.0.113.1'), 400);
  assert.equal(await ask('the-right-key', '203.0.113.1'), 429, 'one visitor is limited');
  assert.equal(await ask('the-right-key', '203.0.113.2'), 400, 'another is not');
  for (let i = 0; i < 20; i++) await ask('wrong', '198.51.100.' + i);
  assert.equal(await ask('wrong', '198.51.100.99'), 429, 'a made-up address is ignored without the key');
});
