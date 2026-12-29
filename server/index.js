const path = require('path');
const { connect, migrate } = require('./db');
const { mailer } = require('./mail');
const { createApp } = require('./app');
const { sweep } = require('./ask');
const { sweepLive, seedTutors } = require('./live');
const { dailyBackup } = require('./backup');
const Anthropic = require('@anthropic-ai/sdk');
const Stripe = require('stripe');

(async () => {
  const env = process.env;
  const production = env.NODE_ENV === 'production' || !!env.REPLIT_DEPLOYMENT;
  if (production) for (const k of ['DATABASE_URL', 'SESSION_SECRET', 'APP_URL', 'SMTP_USER', 'SMTP_PASSWORD', 'EMAIL_FROM'])
    if (!env[k]) throw new Error(`Set ${k} before starting.`);
  const port = Number(env.PORT) || 3000;
  const dir = path.join(__dirname, '..', '.data');
  const db = await connect({ url: env.DATABASE_URL, dir });
  await migrate(db);
  await sweep(db);
  // Lost the authenticator app? Set this once, restart, ask for a new link, then remove it.
  if (env.ADMIN_RESET_2FA === 'yes') {
    await db.query('UPDATE admins SET confirmed=false');
    await db.query('DELETE FROM admin_sessions');
    console.log('Admin two-step sign-in was reset. Remove ADMIN_RESET_2FA now.');
  }
  setInterval(() => sweep(db).catch(e => console.error(e.message)), 6e5).unref();
  const claude = env.ANTHROPIC_API_KEY ? new Anthropic({ timeout: 90000, maxRetries: 1 }) : null;
  if (!claude) console.log('No ANTHROPIC_API_KEY: the AI assistant is off.');
  if (claude && production && !env.ADMIN_EMAIL) throw new Error('Set ADMIN_EMAIL: safety alerts are sent there.');
  const key = env.STRIPE_SECRET_KEY;
  if (key && !env.STRIPE_WEBHOOK_SECRET) throw new Error('Set STRIPE_WEBHOOK_SECRET as well as STRIPE_SECRET_KEY.');
  // Real money only when the launch checklist is done.
  if (key?.startsWith('sk_live') && env.ALLOW_LIVE_PAYMENTS !== 'yes') throw new Error('Live Stripe key: set ALLOW_LIVE_PAYMENTS=yes once the launch checklist is complete.');
  if (!key) console.log('No STRIPE_SECRET_KEY: payments are off.');
  const stripe = key ? new Stripe(key) : null;
  const mail = mailer({ user: env.SMTP_USER, password: env.SMTP_PASSWORD, from: env.EMAIL_FROM, host: env.SMTP_HOST || undefined, production });
  const appUrl = (env.APP_URL || `http://localhost:${port}`).replace(/\/$/, '');
  await seedTutors(db, (env.TUTOR_EMAILS || '').split(','), (env.TUTOR_NAMES || '').split(','));
  const live = () => sweepLive({ db, stripe, mail, appUrl }).catch(e => console.error(e.message));
  await live();
  setInterval(live, 3e5).unref();
  if (env.BACKUP_KEY && env.BACKUP_KEY.length < 20) throw new Error('BACKUP_KEY needs at least 20 characters.');
  if (env.BACKUP_KEY && env.ADMIN_EMAIL) {
    const backup = () => dailyBackup({ db, secret: env.BACKUP_KEY, mail, to: env.ADMIN_EMAIL }).catch(e => console.error('BACKUP FAILED:', e.message));
    backup();
    setInterval(backup, 36e5).unref();
  } else if (production) console.warn('No daily backup: set BACKUP_KEY and ADMIN_EMAIL.');
  const app = createApp({
    stripe,
    webhookSecret: env.STRIPE_WEBHOOK_SECRET,
    db,
    production,
    claude,
    model: env.ANTHROPIC_MODEL || 'claude-opus-5-6',
    adminEmail: env.ADMIN_EMAIL,
    mail,
    secret: env.SESSION_SECRET || 'local-only-not-secret',
    appUrl,
    cookieDomain: env.COOKIE_DOMAIN || undefined,
    relayKey: env.RELAY_KEY || null
  });
  app.listen(port, () => console.log(`Ackee Prep is running at http://localhost:${port}`));
})().catch(e => { console.error(e.message); process.exit(1); });
