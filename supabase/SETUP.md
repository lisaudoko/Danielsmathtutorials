# Daniel Tutorial PEP on Supabase and Hostinger

This replaces the Replit and Resend steps in START-HERE.md.
Hostinger serves the pages at danielsmathtutorials.com/pep. `relay.php` passes `/pep/api/...` to the Supabase function `pep`.

1. `node supabase/build.js` writes `dist/index.ts` and `dist/pep/`.
2. Make the database user `pep_app` and the schema `pep`.
3. Deploy `dist/index.ts` as an Edge Function named `pep`, with Verify JWT off.
4. Secrets: `PEP_DATABASE_URL`, `PEP_RELAY_KEY`, `PEP_CRON_KEY`, `SMTP_USER`, `SMTP_PASSWORD`.
   Optional: `PEP_TUTOR_EMAIL` with `PEP_TUTOR_PASSWORD`, `ANTHROPIC_API_KEY`.
5. Schedule `/cron` every 10 minutes with the `x-cron-key` header.
6. Upload `dist/pep` to Hostinger as `public_html/pep`.

The privacy page still needs checking against these services.
Plan changes and AI packs are still made with `admin.js`, run on a computer with `DATABASE_URL` set.
