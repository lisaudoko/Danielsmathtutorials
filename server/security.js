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

// Simple limit per key, kept in memory. Enough for one server.
function limiter(max, windowMs) {
  const seen = new Map();
  return key => {
    const now = Date.now();
    if (seen.size > 10000) for (const [k, v] of seen) if (v.until < now) seen.delete(k);
    let e = seen.get(key);
    if (!e || e.until < now) seen.set(key, e = { n: 0, until: now + windowMs });
    return ++e.n <= max;
  };
}

module.exports = { hashPassword, checkPassword, newLoginCode, cleanCode, limiter };
