// The server as a Supabase Edge Function named "pep", with "Verify JWT" off: it checks callers itself.
// build.js puts this and the server into one file.
const env = k => Deno.env.get(k) || undefined;
const create = require('./server.js');
const openDb = require('./db.js');
const jobs = require('./jobs.js');
const http = require('node:http');

// Secrets are shared by every function in the project, so ours start with PEP_.
// SMTP_USER and SMTP_PASSWORD are the mailbox the website's own function already uses.
const local = env('PEP_LOCAL') === 'yes'; // only for testing on a computer
for (const k of ['PEP_DATABASE_URL', 'PEP_RELAY_KEY', 'SMTP_USER', 'SMTP_PASSWORD'])
  if (!local && !env(k)) throw new Error(`Add the secret ${k}.`);

jobs.setNames(NAMES);
const db = await openDb('memory', { url: env('PEP_DATABASE_URL'), max: 2, prod: !local });
const app = await create({ db, prod: !local, pages: false, timers: false, relayKey: env('PEP_RELAY_KEY'),
  appUrl: env('PEP_APP_URL') || 'https://danielsmathtutorials.com/pep' });

// Daniel's tutor login, made or changed from two secrets. There is no shell to run admin.js in.
if (env('PEP_TUTOR_EMAIL') && env('PEP_TUTOR_PASSWORD')) {
  if (env('PEP_TUTOR_PASSWORD').length < 12) throw new Error('PEP_TUTOR_PASSWORD needs at least 12 characters.');
  await db.q('insert into tutors(email,name,pass) values($1,$2,$3) on conflict(email) do update set pass=$3',
    [env('PEP_TUTOR_EMAIL').trim().toLowerCase(), 'Daniel', await create.hash(env('PEP_TUTOR_PASSWORD'))]);
}

http.createServer((req, res) => {
  req.url = req.url.replace(/^(\/functions\/v1)?\/pep(?=\/|\?|$)/, '') || '/';
  // Supabase's gateway says who is calling. Without this, one caller looks like many and slips past the limits.
  // The website's relay says it again for its own visitors, so this is replaced for them.
  const caller = req.headers['cf-connecting-ip'];
  if (caller) Object.defineProperty(req, 'ip', { value: caller, configurable: true });
  if (req.url.startsWith('/api/')) return app.app(req, res);
  // A function has no timers of its own. Supabase calls this instead.
  if (req.url === '/cron' && env('PEP_CRON_KEY') && req.headers['x-cron-key'] === env('PEP_CRON_KEY'))
    return app.chores().then(() => res.end('ok'), e => { console.error('chores:', e.message); res.statusCode = 500; res.end(); });
  res.statusCode = 404;
  res.end();
}).listen(Number(env('PORT')) || 8000);
