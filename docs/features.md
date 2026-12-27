# Features

## Booking and payment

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

Each lesson is one file. The page, practice questions, and worksheet all come from it, so they cannot disagree.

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

## Worksheets

- `scripts/make-worksheets.ts` turns each lesson's worksheet problems into two PDFs: problems, and answers with working.
- US Letter paper, black on white, with a name line, topic, grade, and web address.
- Use different problems from the on-page practice.
- Open every generated PDF and look at it before release. Check for cut-off text and enough writing space.

## Subscriptions and premium videos

There are three tiers: Free, Pro, and Premium. Pro and Premium can be paid monthly or yearly, in US dollars, through Stripe. `site/src/data/plans.ts` holds the prices and features. **All of them are placeholders** the owner will change:

| Tier | Monthly | Yearly |
|---|---|---|
| Pro | $9.99 | $99.99 |
| Premium | $12.99 | $120.99 |

Stripe needs one product for each paid tier, with four prices in total. The server chooses the price from the plan and billing names. Never accept an amount from the browser. Before taking payment, show the amount, that it renews automatically, and how to cancel. "Premium content" below means anything only paying members can open.

The sign-up form is `SignupForm.astro`, and its choices are in `site/src/data/profile.ts`. Other ways to sign in are listed in `site/src/data/auth.ts`, starting with Google. Choosing Pro or Premium creates the account first, then opens Stripe Checkout.

**How it fits together**
- Supabase handles sign-in. Stripe Checkout takes subscription payments, and Stripe's customer portal handles card changes and cancellation.
- Stripe tells a Supabase function about each payment. That function, and nothing else, records which plan a person has.
- Tutoring sessions are paid for separately through Cal.com.

**Rules that keep premium content private**
- The website is made of public files, so hiding a premium video with code on the page does not protect it. Never put premium video links, lesson text, or answers in the built site.
- Store premium material in Supabase and return it only after the server checks the person's plan.
- Host videos with a service that supports signed, expiring links. Compare options and prices with the owner first. Unlisted YouTube links are not private.
- Decide access from the server's record, never from the browser or the page shown after checkout.
- The Stripe function must verify Stripe's signature and handle the same message arriving twice.

**Database table:** `subscriptions` with `user_id`, `plan`, `status`, `current_period_end`, `stripe_customer_id`, `stripe_subscription_id`. People can read their own row and change none.

**Managing users:** begin with the Supabase and Stripe dashboards. Build an admin page only when the owner knows what they need that those do not offer.

**Test before launch:** new subscription, declined card, failed renewal, cancellation, upgrade, refund, and a free account trying to open a premium video directly.

## Accounts and progress

Free lessons and worksheets work without an account. Accounts save progress and unlock paid plans.

**Who owns an account:** adults, including college students, have their own. For anyone younger, a parent owns the account under the rules below. The minimum age for a student's own account needs the owner's decision and the adviser's review.

**Children's privacy**
- Only a parent or guardian creates an account for a child, with their own email.
- For each child store a nickname, age, grade, practice results, and the optional sign-up answers: main course, goal, confidence, ways of learning, and weekly time. Use them only to personalize learning, never for advertising. Tell parents not to use a full name.
- Never collect a child's email, photo, birthday, school, location, or free-text messages.
- No advertising or tracking across sites. Do not use analytics on account or practice pages.
- Parents can see, download, and delete everything themselves.
- A checkbox saying "I am the parent" may not count as verifiable consent under COPPA. The consent method, privacy policy, and retention period need review by a qualified adviser before accounts go live. This blocks the launch of accounts, not the rest of the site.

**Sign-up order**
- Ask age before any email or name. If someone signing up for themselves is under `minimumAge` in `auth.ts`, stop and ask for a parent.
- Store the answers only after the account exists. Keep them through the Google redirect, and never put them in a web address.
- People can change or remove every answer later on their account page.

**Database tables**

| Table | Columns |
|---|---|
| `students` | `id`, `account_id`, `is_owner`, `nickname`, `age`, `age_recorded_on`, `grade`, `course`, `goal`, `confidence`, `styles`, `weekly_time`, `created_at` |
| `attempts` | `id`, `student_id`, `lesson_id`, `score`, `total`, `completed_at` |

- Turn on row-level security for both tables. A parent can only reach their own children and those children's attempts.
- Deleting a parent deletes their children. Deleting a child deletes their attempts.
- Test with two parent accounts that neither can read or change the other's data.
- `delete-account` is a server function because removing a sign-in needs a secret key. It must take the user from their verified session, never from an ID sent by the browser.

**Signed-out progress** stays in the browser, using lesson IDs and scores only. When a parent signs in, offer to add it to a child they choose.

**Badges** are worked out from `attempts`, not stored:
- First lesson finished
- Five different lessons finished
- Perfect score
- Every available lesson in a grade finished

No daily streaks and no public rankings.

**Before launch:** Supabase pauses free projects after about a week of low activity, which would break sign-in. Ask the owner about the paid plan, listed at $25 a month in December 2026.

## Reviews

One file per review: text, name as approved, relationship such as "Parent of a Grade 5 student", date, and `permission: true`. The build fails if permission is missing. With no reviews, the section does not appear.
