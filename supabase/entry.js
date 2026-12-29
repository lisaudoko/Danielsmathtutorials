// The Ackee Prep server as a Supabase Edge Function named "ackee-prep", with "Verify JWT" off:
// it checks callers itself. build.js puts this and the server into one file.
const env = k => Deno.env.get(k) || undefined;
const { connect, migrate } = require('./server/db');
const { createApp } = require('./server/app');
const { mailer } = require('./server/mail');
const { sweep } = require('./server/ask');
const { sweepLive, seedTutors } = require('./server/live');
const { dailyBackup } = require('./server/backup');
const http = require('node:http');

// Secrets are shared by every function in the project, so ours start with ACKEE_.
// SMTP_USER and SMTP_PASSWORD are the mailbox the website's own function already uses.
const local = env('ACKEE_LOCAL') === 'yes'; // only for testing on a computer
for (const k of ['ACKEE_DATABASE_URL', 'ACKEE_SESSION_SECRET', 'ACKEE_RELAY_KEY', 'SMTP_USER', 'SMTP_PASSWORD'])
  if (!local && !env(k)) throw new Error(`Add the secret ${k}.`);

const appUrl = (env('ACKEE_APP_URL') || 'https://danielsmathtutorials.com/ackeeprep').replace(/\/$/, '');
const db = await connect({ url: env('ACKEE_DATABASE_URL'), max: 2 });
await migrate(db, MIGRATIONS);

const adminEmail = env('ACKEE_ADMIN_EMAIL');
const claude = env('ANTHROPIC_API_KEY') ? new Anthropic({ apiKey: env('ANTHROPIC_API_KEY'), timeout: 90000, maxRetries: 1 }) : null;
if (claude && !adminEmail) throw new Error('Add the secret ACKEE_ADMIN_EMAIL: safety alerts are sent there.');
const key = env('ACKEE_STRIPE_SECRET_KEY');
if (key && !env('ACKEE_STRIPE_WEBHOOK_SECRET')) throw new Error('Add ACKEE_STRIPE_WEBHOOK_SECRET as well.');
if (key?.startsWith('sk_live') && env('ACKEE_ALLOW_LIVE_PAYMENTS') !== 'yes') throw new Error('Live Stripe key: set ACKEE_ALLOW_LIVE_PAYMENTS=yes once the launch checklist is complete.');
const stripe = key ? new Stripe(key) : null;
const mail = mailer({ user: env('SMTP_USER'), password: env('SMTP_PASSWORD'),
  from: env('ACKEE_EMAIL_FROM') || (env('SMTP_USER') && `Ackee Prep <${env('SMTP_USER')}>`), production: !local });
await seedTutors(db, (env('ACKEE_TUTOR_EMAILS') || '').split(','), (env('ACKEE_TUTOR_NAMES') || '').split(','));

const app = createApp({ db, mail, appUrl, claude, stripe, adminEmail, production: !local,
  webhookSecret: env('ACKEE_STRIPE_WEBHOOK_SECRET'), model: env('ACKEE_MODEL') || 'claude-opus-5-6',
  secret: env('ACKEE_SESSION_SECRET') || 'local-only-not-secret', relayKey: env('ACKEE_RELAY_KEY') || null, premiumFile: PREMIUM });

// A function has no timers of its own. Supabase calls /cron every few minutes instead.
async function chores() {
  await sweep(db);
  await sweepLive({ db, stripe, mail, appUrl });
  if (env('ACKEE_BACKUP_KEY') && adminEmail) await dailyBackup({ db, secret: env('ACKEE_BACKUP_KEY'), mail, to: adminEmail });
}

http.createServer((req, res) => {
  req.url = req.url.replace(/^(\/functions\/v1)?\/ackee-prep(?=\/|\?|$)/, '') || '/';
  // Supabase's gateway says who is calling. Without this, one caller looks like many and slips past the limits.
  // The website's relay says it again for its own visitors, so this is replaced for them.
  const caller = req.headers['cf-connecting-ip'];
  if (caller) Object.defineProperty(req, 'ip', { value: caller, configurable: true });
  if (req.url.startsWith('/api/')) return app(req, res);
  if (req.url === '/cron' && env('ACKEE_CRON_KEY') && req.headers['x-cron-key'] === env('ACKEE_CRON_KEY')) {
    return chores().then(() => res.end('ok'), e => { console.error('CHORES FAILED:', e.message); res.statusCode = 500; res.end(); });
  }
  res.statusCode = 404;
  res.end();
}).listen(Number(env('PORT')) || 8000);
