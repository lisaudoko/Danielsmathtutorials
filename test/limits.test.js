const test = require('node:test');
const assert = require('node:assert');
const { connect, migrate } = require('../server/db');
const { limiter } = require('../server/security');

let db;
test.before(async () => { db = await connect(); await migrate(db); });
test.after(() => db.close());

test('limits are counted in the database, so a restart or a second copy cannot reset them', async () => {
  const one = limiter(db, 'login', 3, 9e5), two = limiter(db, 'login', 3, 9e5);
  assert.deepEqual([await one('a@b.test'), await two('a@b.test'), await one('a@b.test'), await two('a@b.test')], [true, true, true, false]);
  assert.equal(await one('other@b.test'), true);
  assert.equal(await limiter(db, 'reset', 3, 9e5)('a@b.test'), true, 'each limit counts on its own');
});

test('tries made at the same moment are all counted', async () => {
  const lim = limiter(db, 'burst', 5, 9e5);
  const answers = await Promise.all(Array.from({ length: 20 }, () => lim('x')));
  assert.equal(answers.filter(Boolean).length, 5);
});

test('a limit ends when its time is up, and no address or email is stored', async () => {
  const lim = limiter(db, 'short', 1, 200);
  assert.equal(await lim('pat@b.test'), true);
  assert.equal(await lim('pat@b.test'), false);
  await new Promise(done => setTimeout(done, 300));
  assert.equal(await lim('pat@b.test'), true);
  const rows = await db.query('SELECT key FROM rate_limits');
  assert.ok(rows.length && rows.every(r => /^[0-9a-f]{64}$/.test(r.key)));
});
