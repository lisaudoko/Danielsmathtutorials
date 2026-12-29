// One small interface over Postgres. The live site uses DATABASE_URL.
// Without it (your computer, tests) PGlite runs Postgres inside Node.
const fs = require('fs');
const path = require('path');

// Ackee Prep keeps its tables in their own schema. The database is shared with Daniel's website,
// which has its own students and progress tables. Never add public to the search path.
const SCHEMA = 'ackeeprep';

async function connect({ url, dir, max } = {}) {
  if (url) {
    // The transaction pooler forgets the search path between queries.
    if (new URL(url).port === '6543') throw new Error('DATABASE_URL: use the Session pooler string (port 5432), not port 6543.');
    const { Pool } = require('pg');
    const pool = new Pool({
      connectionString: url,
      max,
      verify: (c, done) => c.query(`SET search_path TO ${SCHEMA}`).then(() => done(), done)
    });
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
  await pg.exec(`SET search_path TO ${SCHEMA}`);
  return {
    query: async (sql, params) => (await pg.query(sql, params)).rows,
    tx: fn => pg.transaction(t => fn({
      query: async (sql, params) => (await t.query(sql, params)).rows,
      exec: async sql => { await t.exec(sql); }
    })),
    close: () => pg.close()
  };
}

const fromDisk = () => {
  const from = path.join(__dirname, 'migrations');
  return fs.readdirSync(from).filter(f => f.endsWith('.sql')).sort().map(name => [name, fs.readFileSync(path.join(from, name), 'utf8')]);
};

async function migrate(db, files = fromDisk()) {
  // Look first: a database user limited to this schema may not run CREATE SCHEMA at all.
  if (!(await db.query('SELECT 1 AS x FROM pg_namespace WHERE nspname=$1', [SCHEMA])).length) await db.query(`CREATE SCHEMA ${SCHEMA}`);
  await db.query('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY)');
  const done = new Set((await db.query('SELECT name FROM schema_migrations')).map(r => r.name));
  for (const [name, sql] of files) {
    if (done.has(name)) continue;
    await db.tx(async t => {
      await t.exec(sql);
      await t.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
    });
  }
}

module.exports = { connect, migrate };
