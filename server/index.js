const path = require('path');
const { connect, migrate } = require('./db');
const { mailer } = require('./mail');
const { createApp } = require('./app');
const { sweep } = require('./ask');
const Anthropic = require('@anthropic-ai/sdk');

(async () => {
  const env = process.env;
  const production = env.NODE_ENV === 'production' || !!env.REPLIT_DEPLOYMENT;
  if (production) for (const k of ['DATABASE_URL', 'SESSION_SECRET', 'APP_URL', 'EMAIL_API_KEY', 'EMAIL_FROM'])
    if (!env[k]) throw new Error(`Set ${k} before starting.`);
  const port = Number(env.PORT) || 3000;
  const dir = path.join(__dirname, '..', '.data');
  const db = await connect({ url: env.DATABASE_URL, dir });
  await migrate(db);
  await sweep(db);
  setInterval(() => sweep(db).catch(e => console.error(e.message)), 6e5).unref();
  const claude = env.ANTHROPIC_API_KEY ? new Anthropic({ timeout: 90000, maxRetries: 1 }) : null;
  if (!claude) console.log('No ANTHROPIC_API_KEY: the AI assistant is off.');
  if (claude && production && !env.ADMIN_EMAIL) throw new Error('Set ADMIN_EMAIL: safety alerts are sent there.');
  const app = createApp({
    db,
    production,
    claude,
    model: env.ANTHROPIC_MODEL || 'claude-opus-5-6',
    adminEmail: env.ADMIN_EMAIL,
    mail: mailer({ apiKey: env.EMAIL_API_KEY, from: env.EMAIL_FROM, production }),
    secret: env.SESSION_SECRET || 'local-only-not-secret',
    appUrl: (env.APP_URL || `http://localhost:${port}`).replace(/\/$/, '')
  });
  app.listen(port, () => console.log(`Ackee Prep is running at http://localhost:${port}`));
})().catch(e => { console.error(e.message); process.exit(1); });
