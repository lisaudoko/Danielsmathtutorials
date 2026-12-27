# Build plan

Paste one prompt at a time into Claude Code. Test before you move on.

## Prompt 1: server, accounts and saved progress
> Read CLAUDE.md and BUILD-PLAN.md. Build an Express server that serves `public/` and connects to Postgres through DATABASE_URL. Create the tables in the Database section with migrations. Add parent and student sign-up: a parent signs up with email and password, confirms the email, and creates student profiles with a first name and a login code. Students aged 18 or over may sign up for themselves. Write `public/bridge.js` so that `self.claude.use('db')` and `use('user')` save and load progress through our API. Do not change how the app looks. Write tests for sign-in and for one family trying to read another family's data.

## Prompt 2: Daniel's AI assistant
> Add POST /api/ask and connect `use('sample')` in bridge.js to it, with streaming. Move the instructions in the SYS function of app.js to the server and build them from the student's saved progress. Take one question from the balance as rule 4 says. Limit message length, photos to one per message, and each student to 40 questions a day and 5 a minute. Give each request a maximum answer length. Log token counts and cost per question, not the conversation text. Add safety handling: if a message suggests danger, abuse or self-harm, the assistant answers kindly, points to a trusted adult and local help, and sends an alert to ADMIN_EMAIL without the full text.

## Prompt 3: Premium and question packs
> Add Stripe Checkout in test mode using config/pricing.json, charged in JMD. Products: Premium monthly (subscription), Premium exam season (one payment, no renewal), and packs of 25, 50 and 100. Handle webhooks for payment, renewal, cancellation, failed payment, refund and dispute, once per event id. Only a parent, or a student aged 18 or over, can buy. Replace the test buttons on the Plans page with real ones and show prices from the server. Add a page where the buyer can see receipts and cancel. Move prem.js out of public/ and serve it only to Premium accounts.

## Prompt 4: live tutors
> Build live booking from the `live` and `tutorHours` settings in config/pricing.json, always in the America/Jamaica time zone. Offer it only for the STEM subjects listed there, and have the server refuse any other subject. Tutors are not on duty: the hours are only times that may be requested, and a tutor works only when there is a paid request. Require at least minimumNoticeHours of notice. Flow: 1. the student requests a subject, topic, time and tutor; 2. the parent gets an email, approves and pays in full; 3. only after the Stripe webhook confirms payment is the tutor told; 4. the tutor confirms, or it is offered to the other tutor; 5. if nobody confirms within 12 hours, or by 6 hours before the session, refund in full and tell the family. Hold the slot for 30 minutes while waiting for payment. Do not show a tutor as online or available now. Give each tutor an account where they can block times. Both tutors teach every live subject. Make double booking impossible with a database constraint. Send the tutor the topic, the student's first name and the three weakest topics. Put the meeting link inside the app only. Send reminders 24 hours and 1 hour before. Follow the `live.cancellation` settings: full refund if the family cancels at least 24 hours before the start or before a tutor has confirmed; no refund after that or for a no-show, and the tutor is still paid; if the tutor cancels or misses it, the family chooses a full refund or a free new time. For a pack of 4, apply the rules to one session at a quarter of the pack price. Show these rules before payment and have the parent tick that they accept them.

## Prompt 5: admin
> Build an admin area for ADMIN_EMAIL with two-step sign-in: accounts, payments, bookings, tutor pay owed for each month, AI cost by day, safety alerts, refunds and a report button for wrong questions. Add a report button to every question in the app. Record every admin action.

## Prompt 6: check it and launch
> Act as a security reviewer. Try to get free credits, read another family's data, open Premium content without paying, book a taken slot and replay a Stripe webhook. Fix what you find and add tests. Then add a privacy policy page, terms page, delete-my-account button, daily database backup and an error page. List anything a lawyer must review.

## Database
- `accounts` id, email, password_hash, role (parent, adult_student, tutor, admin), email_confirmed_at
- `students` id, account_id, first_name, login_code_hash, created_at
- `progress` student_id, json, updated_at
- `credits` student_id, free, paid
- `credit_log` id, student_id, change, reason, ref, created_at
- `subscriptions` account_id, student_id, plan, status, ends_at, stripe_id
- `payments` id, account_id, stripe_event_id (unique), kind, amount, currency, status
- `tutors` id, account_id, name, subjects, active
- `tutor_blocks` tutor_id, starts_at, ends_at
- `bookings` id, student_id, tutor_id, subject, topic, starts_at, status, payment_id, meeting_url. Unique on tutor_id and starts_at for active bookings
- `reports` id, student_id, question, note, status
- `alerts` id, student_id, kind, created_at, handled_at
- `audit` id, account_id, action, detail, created_at

## API
- POST /api/signup, /api/login, /api/logout, GET /api/me
- GET and PUT /api/progress
- POST /api/ask
- GET /api/plans, POST /api/checkout, POST /api/stripe/webhook
- GET /api/slots, POST /api/bookings, and approve, confirm, cancel under /api/bookings/:id
- GET /api/premium.js

## How the suggested prices were worked out
Rate used: J$159.8 to US$1. Card fees assumed: 2.9% + US$0.30, plus 1.5% for a card from outside the US and 1% for conversion. AI use assumed: 3,000 tokens in and 400 out for each question, at US$2 and US$10 per million (US$0.01 a question). Measure the real numbers in Prompt 2.

| Item | Price | Card fee | AI or tutor | Left for you |
|---|---|---|---|---|
| Premium, 1 month | J$1,500 | J$129 | J$80 | J$1,291 |
| Exam season, 6 months | J$6,500 | J$399 | J$479 | J$5,622 |
| 25 questions | J$350 | J$67 | J$40 | J$243 |
| 50 questions | J$600 | J$80 | J$80 | J$440 |
| 100 questions | J$1,000 | J$102 | J$160 | J$738 |
| Live 30 min, CSEC | J$2,000 | J$156 | J$1,400 | J$444 |
| Live 30 min, CAPE or A Level | J$2,400 | J$178 | J$1,700 | J$522 |

Hosting, tax, Zoom, email and refunds are not included.

## Launch checklist
- [ ] Lisa has confirmed every price
- [ ] Daniel and the second tutor have agreed in writing to pay, hours, conduct, recording and use of their names
- [ ] Background checks are done for both tutors
- [ ] A teacher has reviewed the questions and lessons for each subject on sale
- [ ] A lawyer has reviewed the privacy policy, terms, refunds, recording consent and Jamaica's Data Protection Act
- [ ] Anthropic's current rules for apps used by people under 18 have been read and followed
- [ ] Stripe has approved the account, and a real card issued in Jamaica has paid and been refunded
- [ ] The Claude API key has a monthly spending limit and an alert
- [ ] The database backup has been restored once as a test
- [ ] Recordings have a set delete date and only the admin can open them
- [ ] The final name and domain are chosen, and the CXC independence notice is in the footer
