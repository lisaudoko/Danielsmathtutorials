// One small interface over Postgres. The live site uses DATABASE_URL.
// Without it (your computer, tests) PGlite runs Postgres inside Node.
const fs = require('fs');
const path = require('path');

async function connect({ url, dir } = {}) {
  if (url) {
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: url });
    pool.on('error', e => console.error('Database connection lost:', e.message));
    return {
      query: async (sql, params) => (await pool.query(sql, params)).rows,
      tx: async fn => {
        const c = await pool.connect();
        try {
          await c.query('BEGIN');
          const out = await fn({
            query: async (sql, params) => (await c.query(sql, params)).rows,
            exec: async sql => { await c.query(sql); }
          });
          await c.query('COMMIT');
          return out;
        } catch (e) {
          await c.query('ROLLBACK');
          throw e;
        } finally {
          c.release();
        }
      },
      close: () => pool.end()
    };
  }
  const { PGlite } = require('@electric-sql/pglite');
  const pg = new PGlite(dir);
  await pg.waitReady;
  return {
    query: async (sql, params) => (await pg.query(sql, params)).rows,
    tx: fn => pg.transaction(t => fn({
      query: async (sql, params) => (await t.query(sql, params)).rows,
      exec: async sql => { await t.exec(sql); }
    })),
    close: () => pg.close()
  };
}

async function migrate(db) {
  await db.query('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY)');
  const done = new Set((await db.query('SELECT name FROM schema_migrations')).map(r => r.name));
  const from = path.join(__dirname, 'migrations');
  for (const name of fs.readdirSync(from).filter(f => f.endsWith('.sql')).sort()) {
    if (done.has(name)) continue;
    await db.tx(async t => {
      await t.exec(fs.readFileSync(path.join(from, name), 'utf8'));
      await t.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
    });
  }
}

module.exports = { connect, migrate };
