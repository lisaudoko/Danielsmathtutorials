# Features

## Booking and payment

**Tutoring booking (built December 28, 2026).** `/book/` is for logged-in people with a confirmed email: fill in details, choose a time on the owner's Calendly (embedded), pay through Stripe at their plan's price, and then the owner is emailed. It all runs in `supabase/functions/stripe/index.ts` with the secrets `CALENDLY_LINK`, `SMTP_USER` and `SMTP_PASSWORD`. One booking every 15 minutes for each account. The email is sent once for each payment (`tutoring_claim` in `schema.sql`). Refunds are made by hand in Stripe. Calendly's free plan cannot tie a booking to a payment, so the owner checks that each paid email has a booking, and cancels bookings nobody paid for.

**Owner's decisions:** $9.99 per 30 minutes, 12% off with Pro and 24% off with Premium (`plans.ts`). Full refund if cancelled at least 24 hours before; none for later cancellations, missed sessions or lateness. If the tutor cancels, the family chooses a refund or a new time. An adult must be there for anyone under 18.

**Scheduling is Calendly**, chosen by the owner so they can block out dates. It replaces the Cal.com plan below.

Use a Cal.com booking page embedded in `/book/`, with the owner's Stripe account connected inside Cal.com. The site never handles card details, and there is no booking code to maintain.

**Flow:** choose session type → choose time → enter details → pay → confirmation email to both sides.

**Ask for:** parent's name and email, student's grade, topic, and optional notes. Do not ask for the child's full name.

**Requirements**
- Times appear in the visitor's own time zone.
- The booking is only confirmed after payment succeeds.
- The price on the page matches the price in Cal.com.
- If the calendar fails to load, the page shows a direct booking link and contact details.
- Test with Stripe in test mode: success, declined card, cancellation, reschedule, refund.

**Check at setup:** Cal.com's current plan limits, because published sources disagree on how many session types the free plan includes. Calendly is the fallback, but its Stripe payments need a paid plan.

**Owner must do:** create the Cal.com and Stripe accounts, complete Stripe's identity checks, and connect a calendar. Claude must not enter passwords or bank details.

## Lessons and practice

**Members-only lessons.** The owner wants lessons to open only for logged-in people.
- The website and its GitHub repository are both public. Lesson content must never be in either one.
- Content is kept in `private/lessons/<grade>/<unit>-<lesson>.json`, which Git ignores. The local preview reads it through `site/astro.config.mjs`.
- `site/src/data/courses.ts` holds the public outline: courses, units, lesson titles, and goals. Each course belongs to a grade in `grades.ts`, so college can have several. Every lesson listed there gets a page, so list one only when its content is ready.
- Mark sign-up and log-in links with `data-logged-out` and member links with `data-logged-in`. `BaseLayout` and `global.css` hide the wrong ones. This only tidies the page. It protects nothing.
- `site/src/lib/lessons.ts` is the one place that fetches a lesson. It reads the `lessons` table in Supabase, which only logged-in people can read. In the preview, add `?view=draft` to a lesson address to see the private file before it is uploaded.
- `npm run lessons` turns the private files into numbered scripts in `private/supabase/`. The owner pastes each into Supabase's SQL editor and runs them in order. After a lesson changes, only that course's files need running again.
- Math in lesson files is plain text with a few marks, listed in `MathText.tsx`.
- **Owner's decision:** every account, including Free, opens all reading lessons and their quizzes. Videos and tutoring features are for Pro and Premium only.
- Never put a video link in a lesson file, because Free accounts can read the whole file. Paid videos need their own table with its own rule.
- Until the setup script is run, the local preview shows logged-in people the private files instead.
- Never commit the owner's workbooks, tutor manuals, or slides. The tutor manuals are marked not for students.

The Grade 3 lessons come from the owner's own course: 8 units and 45 lessons. Each slide deck has the lesson and, in its notes, a video script that explains every wrong answer.

The Calculus 1 lessons also come from the owner: 9 units and an extension, 63 lessons. They use the address `calculus-1` and belong to the `college` grade.

Calculus 2 (`calculus-2`) was built the same way: 9 units and an extension, 57 lessons, also in the `college` grade. The owner's files had no tutor manual for Unit 4, so its key ideas and Try It answers were worked out for the site and still need the owner's check. Each college course has its own tile under Higher education, and the dashboard starts with the main course chosen at sign-up.

**Learning path and dashboard**
- `CoursePath.astro` draws a course as a stream of cards. Lessons open in any order. The first unfinished one is marked, to steer students into order.
- `/learn/` is the dashboard. It shows only the courses in the grade the student registered in, and points to their next lesson. All other grades stay open under Courses, but do not steer students to them. The owner wants them to learn at their own level first.
- People choose a grade at sign-up and can change it on My account. A chosen grade stays for 30 days, enforced by a trigger in `schema.sql`. The owner may change this rule later. Adding and deleting students is switched off in the database until the site offers it, and must not become a way around the rule.
- `CourseCards.astro` is the course box on My learning and, for logged-in people, on Home. It shows a few words about the course (`about` in `courses.ts`), lessons finished, and the quiz average: the best score of each finished quiz, right answers out of all questions. New courses need a short `about`.
- `SideMenu.astro` is the menu for logged-in people. Add an item only when its page works.
- A lesson is finished once all its quiz questions are answered, whatever the score. `site/src/lib/progress.ts` saves it.
- **Owner's plan for later:** besides shards, finishing units earns tokens for AI help, quizzes, and worksheets. Every grade stays open, but only the registered grade earns. Award tokens in the database, never in the browser. Quiz scores are already worked out there.

**Shards** limit quizzes on the Free plan. The owner's rules:
- A student holds up to 10. A new account starts with 10.
- Each question missed uses 1. The second try on it is free. A right answer costs nothing.
- 3 come back every hour, counted from when a full set is first broken into. They carry over between days but never pass 10.
- A unit whose quizzes all have a perfect best score earns 1, once per unit, in any grade.
- At 0, no new question can be answered until more arrive or the person has a paid plan. A question already under way can be finished. Reading lessons are never blocked.
- `answer_question` and `finish_quiz` in `schema.sql` do all of this. The browser cannot write shards, answers or scores. `site/src/lib/shards.ts` calls them, `ShardCount.astro` is the counter in the top right of My learning, Courses, Plans, My account and lessons only (owner's choice; the quiz shows its own count), and `ShardPanel.astro` explains it.
- Lesson files still contain the answers, so a technical person could look them up. That is accepted for practice quizzes.
- Paid plans never use shards: the database checks the plan, and the counter, panel and tour stop are hidden. Until Stripe works nobody can buy a plan, so on Free waiting is the only way to get more.

**Welcome tour** (`Tour.astro`): opens once for each login, on My learning or My account, and again from My account. It can be skipped at every stop, and ends with a small mention of the paid plans. Add a stop only when its page works. Tutoring is left out until booking works.

Each lesson is one file, so the explanation and its practice questions cannot disagree.

**Question types for launch**
- `choice`: pick one of up to four answers
- `number`: type a whole number, decimal, or negative
- `fraction`: type a numerator and denominator

**Answer checking**
- Ignore extra spaces and thousands commas. Treat `0.5` and `.5` as equal.
- Compare fractions exactly using whole numbers, never decimals.
- Accept equivalent fractions, unless the question sets `simplest: true`. In that case say "Right value, now simplify it".
- Treat blank or unreadable input as "not answered", not as wrong.

**Behaviour**
- First wrong answer: show the hint and allow another try.
- Second wrong answer: show the worked solution.
- At the end: show the score and offer to retry missed questions.
- Works by keyboard, and results are announced to screen readers.

## Sound

- A short chime, made in the browser, plays when an answer is marked correct: lesson questions, worksheets, and the home page question. A wrong answer plays a falling tone. There are four different sounds, each used for one thing only: correct answer, wrong answer, end of a quiz (lesson or worksheet, mastered or not) and finished worksheet.
- A lesson quiz ends when every question is answered, a worksheet quiz when it is handed in, and a worksheet when every part is finished.
- It starts on. The setting is on the account page, and the button is also in the header and side menu (inside the menu on phones), and the choice is kept on the device.

## Worksheets

### Unit worksheets (Calculus 2 built December 30, 2026; Calculus 1 and Grade 3 December 31)

- Interactive pages at `/worksheets/<course>/<unit>/`, marked in the browser. Taken from the student workbooks only: the three practice sets, Quiz A and Quiz B, and the skill clinics. Written-answer items are left out because they cannot be marked automatically, and questions that needed drawing are asked in words. The Calculus 1 Unit 0 micro-lessons and Exam A practice are included with Unit 1. The Grade 3 cumulative review is not a unit workbook, so it is left out.
- Where a question could be typed back as its own answer (such as 50 + 40), only a finished number is accepted.
- A finished part turns green with a tick: every question answered in a practice set or clinic, or a quiz handed in and mastered (7 of 8, with 2 of the 3 concept questions).
- Pro and Premium open every unit. Free accounts open Unit 1 of the courses in their registered grade. The database enforces this (`worksheets` table in `schema.sql`). No shards are used.
- Typed answers are accepted in any equivalent form (`site/src/lib/expression.ts`). Answers are saved on the device only, not in the account.
- Content is in `private/worksheets/<course>/<unit>.mjs`. `npm test` works every computed answer out a second way. Worded multiple-choice answers must be re-solved by hand. `npm run lessons` makes the SQL.
- To add a course: write its files, add its grade to `courseGrades` in `scripts/worksheet-format.mjs`, and set `worksheets: true` on it in `courses.ts`.

### Printable worksheets (not built)

- `scripts/make-worksheets.ts` turns each lesson's worksheet problems into two PDFs: problems, and answers with working.
- US Letter paper, black on white, with a name line, topic, grade, and web address.
- Use different problems from the on-page practice.
- Open every generated PDF and look at it before release. Check for cut-off text and enough writing space.

## Subscriptions and premium videos

There are three tiers: Free, Pro, and Premium. Pro and Premium can be paid monthly or yearly, in US dollars, through Stripe. `site/src/data/plans.ts` holds the prices and features. The owner chose these prices on December 27, 2026. The feature lists are still placeholders. The owner runs other businesses on Stripe, so this one needs its own Stripe account:

| Tier | Monthly | Yearly |
|---|---|---|
| Pro | $12.99 | $120.99 |
| Premium | $19.99 | $199.99 |

Stripe needs one product for each paid tier, with four prices in total. The server chooses the price from the plan and billing names. Never accept an amount from the browser. Before taking payment, show the amount, that it renews automatically, and how to cancel. "Premium content" below means anything only paying members can open.

The sign-up form is `SignupForm.astro`, and its choices are in `site/src/data/profile.ts`. Other ways to sign in are listed in `site/src/data/auth.ts`, starting with Google. Choosing Pro or Premium creates the account first, then opens Stripe Checkout.

**How it fits together**
- Supabase handles sign-in. Stripe Checkout takes subscription payments, and Stripe's customer portal handles card changes and cancellation.
- Stripe tells a Supabase function about each payment. That function, and nothing else, records which plan a person has.
- Tutoring sessions are paid for separately through Cal.com.

**Video and tutor buttons:** add `data-upgrade="video"` or `data-upgrade="tutor"` to a link. People without the right plan get `UpgradeDialog.astro`, which offers the plans page. Others follow the link. They are above a lesson's page numbers (video, only when that lesson has one), after its quiz (tutor), and on grade pages with lessons. The owner does not want them on My account. Paid plans do not see the link on grade pages (`data-free-only`), because their videos are inside the lessons.

**Rules that keep premium content private**
- The website is made of public files, so hiding a premium video with code on the page does not protect it. Never put premium video links, lesson text, or answers in the built site.
- Store premium material in Supabase and return it only after the server checks the person's plan.
- Host videos with a service that supports signed, expiring links. Compare options and prices with the owner first. Unlisted YouTube links are not private.
- Decide access from the server's record, never from the browser or the page shown after checkout.
- The Stripe function must verify Stripe's signature and handle the same message arriving twice.

**Database table:** `subscriptions` with `user_id`, `plan` (pro or premium), `ends_at` (empty means no end) and `updated_at`. No row means Free. The browser cannot open the table. It asks `my_plan()`, through `site/src/lib/plan.ts`. Plans paid through Stripe also fill in `stripe_subscription`, `paid_until`, `cancels` and `past_due`. `stripe_customers` links each account to its Stripe customer. No card details are stored.

**How payment works**
- `supabase/functions/stripe/index.ts` is the payment service. The owner pastes it into Supabase as an Edge Function named `stripe`, with Verify JWT off, and saves two secrets there: `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`. After changing the file, it must be pasted and deployed again.
- `/checkout/` shows our own summary beside Stripe's form, colored to match the site. Buttons appear only when `publishableKey` in `site/src/data/billing.ts` is filled in.
- The service never trusts the browser or the content of a message. It asks Stripe for the current state and saves it with `save_stripe_plan`. The page after paying shows success only when the database has the plan.
- It compares each price with Stripe before charging. Prices are in `plans.ts` and in the service, and a test keeps them equal. A new price needs a new Stripe price ID.
- Members change plan, change card and cancel on Stripe's own page, through Manage plan on My account. Upgrades are charged at once for the time left. Downgrades and cancellations wait for the end of the paid time.
- A failed renewal keeps the plan for 14 days. Closing an account first stops the plan from renewing.
- **Going live:** Stripe's live mode has its own price IDs, publishable key, secret key and webhook secret. Remove test rows from `subscriptions` and `stripe_customers` first.

**Lesson assistant (Pro and Premium), named Danny.** An AI that answers questions in a box floating in the bottom-left corner of each lesson (the calculator has the bottom right). The box can be dragged by its title bar and resized by its edges and corners, between 288×352 and 560×720 pixels (keyboard: arrows on the grip button move it, Shift with arrows resizes it), and shows moving dots while Danny thinks. The owner decided on December 28, 2026: students type questions that are not saved, Claude Sonnet 5.6 answers, and questions are paid for with tokens (below).
- `Assistant.tsx` is the panel and `supabase/functions/assistant/index.ts` is the service. The owner pastes the service into Supabase as an Edge Function named `assistant`, with Verify JWT off, and saves `ANTHROPIC_API_KEY` there. After changing the file, deploy it again.
- **Tokens** (owner's choice): 2,000 a month with Premium and 1,000 with Pro, not carried over. Only Premium earns more (tokens already earned stay usable on Pro). Finishing every lesson of a unit in the registered grade earns 50 more, once, kept until used. One token is about 0.1 cent of API cost, worked out in `tokensFor` in the service, so a typical question is roughly 12. `assistant_take` sets aside up to 40 and `assistant_settle` charges the real cost. A question that gets no answer costs nothing. `award_tokens` in `schema.sql` pays out, and maps `calculus-*` courses to college.
- Only counts are stored. Never save or log what a student types or what is answered.
- The service reads the lesson from the database, not from the browser. Its instructions keep it to the lesson's math and questions about this website, refuse personal ones, stop it giving quiz answers, and tell a child in trouble to find a trusted adult.
- Server-side fallback is on, so another Claude model answers if the safety check wrongly declines a question.
- Anthropic's rules for products children use: say it is an AI, add safeguards, follow children's privacy law and say so publicly.
- **Before real families use it:** the children's privacy review, including how long Anthropic keeps what is sent, and whether there must be a way to report a bad answer.

**Giving someone a plan by hand:** in Supabase's SQL editor, run `select public.set_plan('person@example.com', 'pro');` with `pro`, `premium` or `free`. The website cannot run it.

**Videos** are on Bunny Stream (owner's choice). The owner wants the written lesson unchanged, with "Watch the lesson" above the page numbers (`WatchLesson.tsx`). It stays there while pages change.
- `private/videos.json` lists which video belongs to which lesson. After adding some, run `npm run lessons`, and the owner runs the `videos` file in Supabase. Lessons without a video show no button.
- **Owner's decision (December 31, 2026):** on Pro, a video opens once every earlier lesson in that course is finished (its quiz answered). Premium watches in any order. Reading lessons stay open to everyone. `video_lock` in `schema.sql` enforces this.
- `watch_video` in `schema.sql` checks the plan, then signs a player link that lasts 4 hours. Bunny's embed view token authentication must stay on, or the links work without a token.
- The token key is encrypted in Supabase's Vault. The owner saves it with `select public.set_video_key('...');`. It must never be in the code or the chat.
- Before launch: add the domain under Allowed domains in Bunny, decide whether to protect direct video files too, and cover Bunny's player in the privacy policy, because children's devices connect to it.

**Managing users:** begin with the Supabase and Stripe dashboards. Build an admin page only when the owner knows what they need that those do not offer.

**Test before launch:** new subscription, declined card, failed renewal, cancellation, upgrade, refund, and a free account trying to open a premium video directly.

## Accounts and progress

Free resources work without an account. Lessons need a login. Accounts also save progress and unlock paid plans.

**Who owns an account:** adults, including college students, have their own. For anyone younger, a parent owns the account under the rules below. The minimum age for a student's own account needs the owner's decision and the adviser's review.

**Children's privacy**
- Only a parent or guardian creates an account for a child, with their own email.
- For each child store a nickname, age, grade, practice results, and the optional sign-up answers: main course, goal, confidence, ways of learning, and weekly time. Use them only to personalize learning, never for advertising. Tell parents not to use a full name.
- Never collect a child's email, photo, birthday, school, location, or free-text messages. One exception, chosen by the owner: questions typed to the lesson assistant are sent to Anthropic to be answered and are not saved by the site.
- No advertising or tracking across sites. Do not use analytics on account or practice pages.
- Parents can see, download, and delete everything themselves.
- A checkbox saying "I am the parent" may not count as verifiable consent under COPPA. The consent method, privacy policy, and retention period need review by a qualified adviser before accounts go live. This blocks the launch of accounts, not the rest of the site.

**Sign-up order**
- Ask age before any email or name. If someone signing up for themselves is under `minimumAge` in `auth.ts`, stop and ask for a parent.
- Store the answers only after the account exists. Keep them through the Google redirect, and never put them in a web address.
- People can change or remove every answer later on their account page.

**How it is connected:** `site/src/lib/supabase.ts` holds the project address and publishable key. `supabase/schema.sql` holds the tables and access rules, and its trigger saves the sign-up answers with the new account. Accounts work in the local preview only, because `ready` in `auth.ts` is off for the built site. Supabase's built-in email is for testing. Connect a proper email service before launch.

**Database tables**

| Table | Columns |
|---|---|
| `students` | `id`, `account_id`, `is_owner`, `nickname`, `age`, `age_recorded_on`, `grade`, `grade_chosen_at`, `course`, `goal`, `confidence`, `styles`, `weekly_time`, `created_at` |
| `progress` | `student_id`, `grade`, `lesson`, `score`, `total`, `completed_at`. One row per finished lesson, with the best score |
| `shards` | `student_id`, `amount`, `counted_from` |
| `quiz_answers` | `student_id`, `grade`, `lesson`, `question`, `first_right`, `done`. The latest answer to each question |
| `perfect_units` | `student_id`, `grade`, `unit`, `earned_at` |

- Turn on row-level security for every table. A parent can only reach their own children and those children's progress.
- Deleting a parent deletes their children. Deleting a child deletes their progress.
- Test with two parent accounts that neither can read or change the other's data.
- **Closing an account:** My account has "Delete account". The account is locked at once by the database rules, and every device is logged out. For 14 days it can be reopened at `/restore/`, but only after logging in with a code or link from the account's email. A password alone is refused. After that an hourly job (`pg_cron`, in `schema.sql`) deletes the login, students, and progress for good.
- When tokens exist: the email stays taken for the 14 days, but someone can sign up fresh afterward or use another email. Do not give free tokens just for signing up.
- Closing an account also stops the plan from renewing. The customer details held by Stripe still need their own deletion.
- Supabase's own login records and backups can keep an email address for a while longer. The privacy policy must say so, after the adviser checks it.

**Signed-out progress** stays in the browser, using lesson IDs and scores only. When a parent signs in, offer to add it to a child they choose.

**Badges** are worked out from `progress`, not stored:
- First lesson finished
- Five different lessons finished
- Perfect score
- Every available lesson in a grade finished

No daily streaks and no public rankings.

**Before launch:** Supabase pauses free projects after about a week of low activity, which would break sign-in. Ask the owner about the paid plan, listed at $25 a month in December 2026.

## Reviews

One file per review: text, name as approved, relationship such as "Parent of a Grade 5 student", date, and `permission: true`. The build fails if permission is missing. With no reviews, the section does not appear.

## Calculator

- Every lesson from Grade 6 up has a pop-up calculator, chosen by the course's grade in `calculatorFor` (`grades.ts`). Middle school gets a basic one; high school and college get a scientific one. College starts in radians, high school in degrees.
- **When the owner sends new lessons:** read each one and work out where a calculator helps and where it would do the thinking for the student. Then propose which lessons should have it. Until then, all of them do.

## Account emails

`npm run emails` writes the designs to `supabase/emails/`. The owner pastes them into Supabase by hand:

| File | Supabase template |
|---|---|
| `confirm-sign-up.html` | Confirm sign up |
| `reopen-code.html` | Magic link or OTP |
| `reset-password.html` | Reset password |

The logo and waves are in `supabase/emails/images/`, uploaded to a public Storage bucket named `brand`. Nothing private belongs in that bucket.
