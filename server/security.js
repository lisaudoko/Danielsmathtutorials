const crypto = require('crypto');
const { promisify } = require('util');
const scrypt = promisify(crypto.scrypt);

const hashPassword = async password => {
  const salt = crypto.randomBytes(16);
  return `${salt.toString('hex')}:${(await scrypt(password, salt, 64)).toString('hex')}`;
};
const checkPassword = async (password, stored) => {
  const [salt, key] = stored.split(':');
  const got = await scrypt(password, Buffer.from(salt, 'hex'), 64);
  return crypto.timingSafeEqual(got, Buffer.from(key, 'hex'));
};

// Letters and numbers that are hard to mix up (no 0 O 1 I L).
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newLoginCode = () => {
  const c = Array.from({ length: 10 }, () => CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]).join('');
  return `${c.slice(0, 5)}-${c.slice(5)}`;
};
const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// A limit per key, counted in the database. "name" keeps different limits apart.
// Always await it: it answers true while the caller is still within the limit.
function limiter(db, name, max, windowMs) {
  return async key => {
    const id = crypto.createHash('sha256').update(`${name}:${key}`).digest('hex');
    if (Math.random() < 0.01) await db.query('DELETE FROM rate_limits WHERE until < now()');
    const [row] = await db.query(
      `INSERT INTO rate_limits AS r (key, n, until) VALUES ($1, 1, now() + $2 * interval '1 millisecond')
       ON CONFLICT (key) DO UPDATE SET
         n = CASE WHEN r.until < now() THEN 1 ELSE LEAST(r.n + 1, 1000000) END,
         until = CASE WHEN r.until < now() THEN excluded.until ELSE r.until END
       RETURNING n`, [id, windowMs]);
    return row.n <= max;
  };
}

module.exports = { hashPassword, checkPassword, newLoginCode, cleanCode, limiter };
