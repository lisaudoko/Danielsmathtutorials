# Ackee Prep on Supabase

Hostinger serves the website. `relay.php` passes `/ackeeprep/api/...` to the Supabase function `ackee-prep`.
This replaces the Replit steps in SETUP-REPLIT.md. The database user from step 1 there is still used.

1. On your computer: `node supabase/build.js`. It writes `supabase/dist/index.ts`, which holds the paid content.
2. Supabase > Edge Functions > Deploy a new function > Via Editor. Name it `ackee-prep`, paste the file, deploy.
3. In the function's settings, switch **Verify JWT** off.
4. Add the secrets (Edge Functions > Secrets): `ACKEE_DATABASE_URL`, `ACKEE_SESSION_SECRET`, `ACKEE_RELAY_KEY`,
   `ACKEE_BACKUP_KEY`, `ACKEE_CRON_KEY`, `ACKEE_ADMIN_EMAIL`, `SMTP_USER`, `SMTP_PASSWORD`.
5. Schedule `/cron` every 5 minutes with pg_cron and pg_net, sending the `x-cron-key` header.
6. Upload the website folder to Hostinger.

Optional secrets: `ACKEE_STRIPE_SECRET_KEY`, `ACKEE_STRIPE_WEBHOOK_SECRET` (webhook address:
`https://<project>.supabase.co/functions/v1/ackee-prep/api/stripe/webhook`), `ANTHROPIC_API_KEY`,
`ACKEE_TUTOR_EMAILS`, `ACKEE_TUTOR_NAMES`, `ACKEE_EMAIL_FROM`.

Before real students: the limits on password guessing are kept in memory, which a function forgets often.
Move them into the database.
