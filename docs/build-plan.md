# Build plan

Tick an item only when it has been checked. The owner wants to guide each page: ask about one page at a time, build it, show it, then move on.

## Phase 1: Foundation

- [x] Keep the project outside OneDrive
- [x] Site, layout, header, footer, and 404 page
- [x] First version of every main page
- [x] Code history in Git, backed up to GitHub. The repository is public, so never commit private details.

## Phase 2: Finish each page with the owner

A page that is not ready passes `draft` to `BaseLayout`, which shows a yellow notice. Remove it when the page is finished.

- [ ] Home
- [ ] Sign up and Log in design (the forms are switched off in `site/src/data/auth.ts`)
- [x] Lessons by Grade, and the grade pages
- [ ] Free Resources: finish or remove the "Planned" list
- [x] About: real background and photo
- [ ] Plans: tiers, features, prices
- [ ] Book Tutoring: details in `questions.md`
- [ ] Contact, Privacy, and Terms pages

## Phase 3: Booking

- [x] Tutoring request form for logged-in people, built and tested against a stand-in
- [x] Owner deploys the tutoring service and receives a test request
- [x] Owner sets up Calendly and Stripe, with step-by-step help
- [x] Replace the switched-off form with the real calendar and payment

**Finished when** a test booking shows the right price, takes a test payment, reaches the owner's calendar, and emails both sides. A declined card must not create a confirmed booking.

## First public launch

- [ ] Owner has reviewed every page, price, and policy
- [ ] No page still has a `draft` notice. Take unfinished pages out of the menu and the build.
- [ ] Video and tutor buttons (`data-upgrade`) are live only if those features exist and can be bought. Otherwise remove them for launch.
- [ ] No placeholders, dead links, or invented claims
- [ ] Sign-up prompts are live only if accounts work and every feature listed in `plans.ts` exists. Otherwise remove them for launch.
- [ ] Titles, descriptions, sitemap, and share images present
- [ ] Lighthouse mobile scores of 90 or more for performance, accessibility, and SEO
- [ ] Current Hostinger files backed up
- [ ] Owner approves replacing the old site
- [ ] Contents of `site/dist/` uploaded, including the hidden `.htaccess`
- [ ] Live site checked, including one real booking that is then refunded

## Phase 4: Lessons and practice

- [x] Lesson file rules and the practice screen
- [x] All 45 Grade 3 lessons built from the owner's slides and tested with a stand-in database
- [x] Owner sets up Supabase, then lessons are checked with a real login
- [x] Calculus 1 lessons, learning path, dashboard, and saved progress built
- [ ] Owner runs files 1 to 3 in `private/supabase/`, then Calculus and saved progress are checked with a real login
- [ ] Owner reads and approves the Calculus 1 lessons
- [x] Calculus 2 lessons built, added to Courses, sign-up and the dashboard
- [ ] Owner runs the Calculus 2 files in `private/supabase/`, then reads and approves the lessons (Unit 4 answers first)
- [x] Shards for Free quizzes, and the welcome tour
- [ ] Owner runs `1-setup.sql` again, then shards are checked with a real login
- [ ] Owner reads and approves the Grade 3 lessons
- [ ] Graded unit worksheets: Calculus 2 built. Owner runs `1-setup.sql` and the Calculus 2 worksheets file in Supabase, tries them, and gives feedback before the other courses
- [ ] Lessons and worksheets, one grade at a time

## Phase 5: Login and accounts

- [ ] Owner creates the Supabase project, with step-by-step help
- [ ] Sign-up, log in, log out, and password reset
- [ ] Continue with Google: owner creates the Google sign-in credentials, with step-by-step help
- [x] Account deletion with 14 days to change your mind
- [x] Supabase sends email through the owner's Hostinger mailbox
- [ ] Before launch: move automatic emails to a separate no-reply mailbox and raise the hourly email limit in Supabase
- [x] Calculator in lessons from Grade 6 up
- [ ] Data download
- [ ] Parent-owned child profiles and saved progress
- [ ] Two-account privacy test
- [ ] Consent method and privacy policy reviewed by a qualified adviser

## Phase 6: Subscriptions and premium videos

- [ ] Owner chooses tiers, prices, and a video host
- [x] Stripe Checkout, customer portal, and the function that records plans, built and tested against a stand-in
- [x] Owner deploys the payment service in Supabase, then a test payment is made with Stripe's test card
- [x] Plans stored in the database, set by hand until Stripe is connected
- [x] Paid plans have no shard limit, checked by the database
- [ ] Owner runs `1-setup.sql` again, then Pro is checked with a real login
- [x] Lesson videos with signed Bunny links, starting with Calculus 1 Unit 1
- [ ] Owner runs the setup and videos files and saves the Bunny key, then a video is checked with a real login
- [ ] Every test listed under subscriptions in `features.md`
- [x] Lesson assistant for Premium built and tested against a stand-in
- [ ] Owner gets an Anthropic key and deploys the assistant, then its answers are checked for math and safety
- [x] Assistant and tokens listed under Pro and Premium in `plans.ts` (the owner asked for this before the privacy review)
- [ ] Children's privacy review covers the assistant
