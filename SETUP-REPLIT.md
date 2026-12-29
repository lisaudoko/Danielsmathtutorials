# Trial run of Ackee Prep

> **No DNS setup needed.** The website passes sign-ins to the server itself (`relay.php`). Skip the `api.danielsmathtutorials.com` parts below.
> Add the secret `RELAY_KEY` (it matches `relay-key.php` in the uploaded folder), and use
> `https://danielsmathtutorials.replit.app/api/stripe/webhook` as the Stripe webhook address.

The **server** (accounts, progress, payments, AI) runs on Replit. The website and, later, the phone app both use it.
The **website** is plain files on Hostinger, at `danielsmathtutorials.com/ackeeprep`.

This puts both online with **test payments** so you can try everything. No real money moves.
Menu names on these sites change. If one does not match, look for the nearest one.

## Before you start

Make these accounts. Never paste a key into a chat or into the code.

| Service | What it does | What you need from it |
|---|---|---|
| Replit (a paid plan for publishing) | Runs the server | |
| Hostinger (you have it) | The website, the domain settings and email | A mailbox and its password |
| Supabase | Database | A connection string |
| Stripe (test mode) | Payments | A secret key and a webhook secret |
| Anthropic Console | The AI assistant | An API key |

The AI key and the publishing plan cost real money. In the Anthropic Console, set a monthly spending limit first.

## 1. Database

Ackee Prep lives inside the Daniel's Math Tutorials database, in its own section called `ackeeprep`. It gets its own database user, which cannot read or change the website's tables.

1. In a password manager, make a long password using only letters and numbers. This is for the new database user.
2. In Supabase, open the Daniel's Math Tutorials project, then **SQL Editor**. Paste this, put your password in place of `PUT-PASSWORD-HERE`, and press **Run**:

```
create role ackeeprep_app login password 'PUT-PASSWORD-HERE';
grant ackeeprep_app to postgres;
create schema ackeeprep authorization ackeeprep_app;
alter role ackeeprep_app set search_path = ackeeprep;
```

3. Press **Connect** and copy the **Session pooler** connection string (port `5432`).
4. In that string, change the user name from `postgres.xxxx` to `ackeeprep_app.xxxx` (keep the part after the dot). Put in the new password, and add `?sslmode=no-verify` to the end. This encrypts the connection but does not check the server's certificate. Ask for the certificate to be checked before real families use the app.

Do not add `ackeeprep` to the exposed schemas in Supabase's API settings.

The app creates its own tables the first time it starts.

## 2. Email

Ackee Prep sends email through a Hostinger mailbox, `daniel@danielsmathtutorials.com`.

1. In Hostinger, open **Emails** and check the mailbox works.
2. To send from another address, add an **alias** to that mailbox, such as `hello@danielsmathtutorials.com`. An alias has no password of its own.
3. The server keeps the mailbox password, and that password also opens the mailbox's inbox. A separate mailbox used only for Ackee Prep is safer, if your plan includes one.

## 3. Get the code onto Replit

1. Go to `replit.com/import`, choose GitHub and pick `lisaudoko/Danielsmathtutorials`.
2. If Replit's Agent offers to change or set up the app, say no.
3. Open the **Shell** and run:

```
git fetch origin
git checkout ackee-prep
npm install
ls server public
```

You should see `app.js` in `server` and `index.html` in `public`.

## 4. Add the paid content

1. In the file list, make the folder `server/premium`.
2. Upload this file from your computer into it: `C:\Users\Mommy\ackee-prep\server\premium\prem.js`

It is not on GitHub, on purpose. Never add it there.

## 5. Choose the address and the server type

1. Open **Publishing** and choose **Reserved VM**. Not Autoscale: reminders, refunds and backups stop when a server sleeps.
2. Build command: `npm install`. Run command: `npm start`.
3. Do not publish yet. After the first publish, add the custom domain `api.danielsmathtutorials.com` in Replit, and add the records Replit shows into Hostinger's DNS settings. The sign-in only works when the server is on your own domain, not on a `replit.app` address.

Choose the server type now. Changing it later can remove your published secrets.

## 6. Secrets

Add these to the **published app's** secrets (under Publishing settings). Secrets in the workspace are separate and are not used by the published app.

Make `SESSION_SECRET` and `BACKUP_KEY` by running this in the Shell twice:

```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

| Name | Value |
|---|---|
| `DATABASE_URL` | The string from step 1 |
| `APP_URL` | `https://danielsmathtutorials.com/ackeeprep` (the **website** address, no `/` at the end) |
| `COOKIE_DOMAIN` | `danielsmathtutorials.com` |
| `SESSION_SECRET` | First random value. Never change it: your admin sign-in depends on it |
| `BACKUP_KEY` | Second random value. **Save a copy in your password manager.** Backups cannot be opened without it |
| `SMTP_USER` | `daniel@danielsmathtutorials.com` (the mailbox, not the alias) |
| `SMTP_PASSWORD` | That mailbox's password |
| `EMAIL_FROM` | The alias, such as `Ackee Prep <hello@danielsmathtutorials.com>` |
| `ADMIN_EMAIL` | Your email |
| `TUTOR_EMAILS` | Daniel's email, then the second tutor's, with a comma. For the trial, use an address you can read that is different from your parent test address |
| `TUTOR_NAMES` | `Daniel,` then the second tutor's name |
| `ANTHROPIC_API_KEY` | Your Anthropic key |

Leave out the two Stripe secrets for now. Leave `ALLOW_LIVE_PAYMENTS` unset.

Now press **Publish**. Open the logs. You should see `Ackee Prep is running`. You should **not** see `Premium content file not found`. Then add the custom domain from step 5.

## 6b. Put the website on Hostinger

1. On your computer, open a terminal in `C:\Users\Mommy\daniels-website\site` and run `npm run build`.
2. In Hostinger's File Manager, open the folder for `danielsmathtutorials.com` (usually `public_html`) and make a folder `ackeeprep`.
3. Upload everything inside `site\dist\ackeeprep` into it. This leaves the rest of your current site as it is.
4. Open `https://danielsmathtutorials.com/ackeeprep/`.

## 7. Stripe, in test mode

1. In Stripe, switch to **test mode** (or a sandbox).
2. Copy the secret key. It starts `sk_test_`.
3. Add a webhook (Stripe may call it an event destination):
   - Address: `https://api.danielsmathtutorials.com/api/stripe/webhook`
   - API version: the newest one
   - Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated`, `customer.subscription.deleted`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.closed`
4. Copy the webhook's signing secret. It starts `whsec_`.
5. Add both to the published secrets as `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`, then publish again.

## 8. Try it

Page names below come after `https://danielsmathtutorials.com/ackeeprep`.

Test card: `4242 4242 4242 4242`, any future date, any three digits.

- [ ] **Admin:** open `/admin.html`, ask for a link, set a password, add the key to an authenticator app.
- [ ] **A backup email** arrived at your admin address.
- [ ] **Parent:** sign up, confirm the email, add a student, write down the login code.
- [ ] **Forgot password:** reset it from the sign-in page.
- [ ] **AI assistant:** switch it on for the student, sign in with the code, ask a question. The count goes down by one.
- [ ] **Question pack:** buy 25. The count goes up after payment.
- [ ] **Premium monthly:** buy it. The challenge questions open.
- [ ] **Cancel Premium** on the billing page. It stays on until the date shown.
- [ ] **Tutor:** open `/tutor.html`, ask for a link, set a password.
- [ ] **Live session:** ask for one as the student, pay as the parent, confirm as the tutor with a meeting link.
- [ ] **Cancel that session.** Stripe shows a refund.
- [ ] **Refund** the question pack from the admin area. The questions are removed.
- [ ] **Report a problem** on a question. It shows in the admin area.
- [ ] **Delete the account.** Monthly Premium is cancelled in Stripe.
- [ ] In Stripe, the webhook shows no failed deliveries.

## 9. Test a backup

1. Make a second, empty Supabase project.
2. Save the backup file from your email and upload it to the Replit workspace as `backup.bin`.
3. In the Shell, with your own values in place of the dots:

```
BACKUP_KEY='...' DATABASE_URL='...' node server/backup.js restore backup.bin
```

4. It should print `Done.` Check the tables in the second project have rows.
5. Delete `backup.bin` from Replit, and delete the second project.

## If something goes wrong

| What you see | Likely cause |
|---|---|
| "That request came from another site", or nothing loads after sign-in | `APP_URL` does not match the address in your browser (watch for `www.`) |
| Signed in, but each student sees the wrong saved work | `COOKIE_DOMAIN` is missing |
| App stops at once with "Set ... before starting" | That secret is missing from the published app |
| No email arrives | Wrong `SMTP_PASSWORD`, or `EMAIL_FROM` is not the mailbox or one of its aliases |
| Paid but nothing changed | Webhook address or signing secret is wrong. Check deliveries in Stripe |
| Database connection error | Use the Session pooler string, with the right password |
| Premium lessons are empty | `server/premium/prem.js` is missing. Upload it and publish again |

Copy any error from the logs to me, but check first that it holds no key or password.

## Not ready for real families yet

The trial is not a launch. Before that: a lawyer's review (`LEGAL-REVIEW.md`), the launch checklist in `BUILD-PLAN.md`, the gaps in the privacy and terms pages, and the line that says sessions are recorded.
