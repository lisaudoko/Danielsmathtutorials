const test = require('node:test');
const assert = require('node:assert');
const { connect, migrate } = require('../server/db');

test('tables with the same names in the shared database are left alone', async () => {
  const db = await connect();
  await db.query('CREATE TABLE public.students (theirs int)');
  await db.query('CREATE TABLE public.progress (theirs int)');
  await db.query('INSERT INTO public.students VALUES (1)');
  await migrate(db);
  await migrate(db); // a restart is safe
  const outside = await db.query("SELECT table_name AS t FROM information_schema.tables WHERE table_schema='public' ORDER BY 1");
  assert.deepEqual(outside.map(r => r.t), ['progress', 'students']);
  assert.equal((await db.query('SELECT theirs FROM public.students'))[0].theirs, 1);
  await db.close();
});

test('the transaction pooler is refused', async () => {
  await assert.rejects(connect({ url: 'postgresql://u:p@host.example:6543/postgres' }), /Session pooler/);
});
