// A daily copy of the database, encrypted, emailed to the admin so it is kept somewhere else.
// By hand:  node server/backup.js save backup.bin
//           node server/backup.js restore backup.bin   (into an empty database only)
const crypto = require('crypto');
const zlib = require('zlib');

// In the order they can be put back. Sign-in sessions, email links and try counts are left out on purpose.
const TABLES = ['accounts', 'students', 'subscriptions', 'payments', 'tutors', 'tutor_blocks', 'bookings', 'refunds',
  'progress', 'credits', 'credit_log', 'ai_calls', 'reports', 'alerts', 'audit', 'stripe_events', 'admins', 'used_free'];
const SKIPPED = ['sessions', 'email_tokens', 'admin_tokens', 'admin_sessions', 'backups', 'rate_limits', 'schema_migrations'];

const keyFrom = (secret, salt) => crypto.scryptSync(secret, salt, 32);
const versions = async q => (await q.query('SELECT name FROM schema_migrations ORDER BY name')).map(r => r.name);

async function makeBackup(db, secret) {
  const data = await db.tx(async t => {
    const out = { migrations: await versions(t), tables: {} };
    for (const name of TABLES) out.tables[name] = (await t.query(`SELECT COALESCE(json_agg(x), '[]')::text AS rows FROM ${name} x`))[0].rows;
    return out;
  });
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyFrom(secret, salt), iv);
  const body = Buffer.concat([cipher.update(zlib.gzipSync(JSON.stringify(data))), cipher.final()]);
  return Buffer.concat([salt, iv, cipher.getAuthTag(), body]);
}

async function restoreBackup(db, secret, file) {
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyFrom(secret, file.subarray(0, 16)), file.subarray(16, 28));
  decipher.setAuthTag(file.subarray(28, 44));
  const data = JSON.parse(zlib.gunzipSync(Buffer.concat([decipher.update(file.subarray(44)), decipher.final()])));
  await db.tx(async t => {
    if (JSON.stringify(await versions(t)) !== JSON.stringify(data.migrations)) throw new Error('The backup is from a different version of the app.');
    if ((await t.query('SELECT 1 AS x FROM accounts LIMIT 1')).length) throw new Error('That database already has accounts. Restore into an empty one.');
    for (const name of TABLES) {
      await t.query(`INSERT INTO ${name} SELECT * FROM jsonb_populate_recordset(NULL::${name}, $1::text::jsonb)`, [data.tables[name]]);
      // Numbering carries on after the restored rows.
      const [has] = await t.query(`SELECT 1 AS x FROM information_schema.columns WHERE table_schema=current_schema() AND table_name=$1 AND column_name='id' AND column_default LIKE 'nextval%'`, [name]);
      if (has) await t.query(`SELECT setval(pg_get_serial_sequence('${name}', 'id'), COALESCE((SELECT max(id) FROM ${name}), 0) + 1, false)`);
    }
  });
}

// Sends one backup per Jamaica day. The day is claimed first, so two servers do not both send.
async function dailyBackup({ db, secret, mail, to, now = Date.now() }) {
  const day = new Date(now - 5 * 36e5).toISOString().slice(0, 10);
  const [claimed] = await db.query('INSERT INTO backups (day) VALUES ($1) ON CONFLICT DO NOTHING RETURNING day', [day]);
  if (!claimed) return false;
  try {
    const file = await makeBackup(db, secret);
    await mail({ to, subject: `Ackee Prep backup ${day}`, text: 'The encrypted database backup is attached. It needs BACKUP_KEY to open. Delete old copies after 30 days.',
      attachments: [{ filename: `ackee-prep-${day}.bin`, content: file.toString('base64') }] });
  } catch (e) {
    await db.query('DELETE FROM backups WHERE day=$1', [day]); // try again later
    throw e;
  }
  return true;
}

module.exports = { makeBackup, restoreBackup, dailyBackup, TABLES, SKIPPED };

if (require.main === module) (async () => {
  const fs = require('fs'), path = require('path');
  const { connect, migrate } = require('./db');
  const [action, file] = process.argv.slice(2);
  const secret = process.env.BACKUP_KEY;
  if (!['save', 'restore'].includes(action) || !file) throw new Error('Use: node server/backup.js save|restore <file>');
  if (!secret) throw new Error('Set BACKUP_KEY first.');
  const db = await connect({ url: process.env.DATABASE_URL, dir: path.join(__dirname, '..', '.data') });
  await migrate(db);
  if (action === 'save') fs.writeFileSync(file, await makeBackup(db, secret));
  else await restoreBackup(db, secret, fs.readFileSync(file));
  await db.close();
  console.log('Done.');
})().catch(e => { console.error(e.message); process.exit(1); });
