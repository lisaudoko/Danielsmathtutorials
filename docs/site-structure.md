# Site structure

## Site map

```
/                             Home
/lessons/                     Choose a grade
/lessons/grade-3/             One grade: its topics
/lessons/grade-3/fractions/   One lesson: explanation, example, practice
/resources/                   Free printable charts and worksheets
/resources/addition-worksheet/  One resource
/worksheets/calculus-2/1/      Graded unit worksheet (paid plans; Unit 1 free)
/book/                        How tutoring works, then calendar and payment
/pricing/                     Free and paid plans
/ackeeprep/                   The Ackee Prep website (plain files in site/public/ackeeprep/)
/about/                       The tutor, and reviews when there are real ones
/contact/                     Email
/signup/                      Create an account and choose a plan
/login/                       Log in
/account/                     Profile, plan, and progress (not built yet)
/privacy/                     Privacy policy (draft, awaiting review)
/terms/                       Terms, cancellations, refunds (draft, awaiting review)
/404.html                     Page not found
```

Grade addresses are `kindergarten`, `grade-1` to `grade-12`, and `college`. College courses have their own, such as `calculus-1` and `calculus-2`. `/learn/` is the dashboard for logged-in people.

**Main menu:** Lessons, Free Resources, Tutoring, Plans, About, Log in, and a Sign up button.
**Footer:** the same pages in groups, plus Contact, Privacy, and Terms once they exist.

**Main goal:** visitors sign up for a plan, free or premium. Invite them gently: the Sign up button in the menu, the top and bottom of Home, and one `SignupPrompt` at the end of a page. `TryQuestion.astro` also invites people after a question. The owner took it off Home, so it is kept for the lesson pages. No pop-ups, countdowns, or blocked free content.

The descriptions below are the goal for each page. The owner guides the final content, and their direction wins over this file.

## What each page must do

### Home
Help a parent book, and help a student start learning.
1. Headline saying what this is and who it is for, with "Book a session" and "Find a lesson"
2. A grade picker that goes straight to that grade
3. One real practice question that works on the page
4. How tutoring works, in three steps
5. A real review, if there is one
6. A short mention of Ackee Prep with a link to it. It is not in the menu or footer. It stays hidden on the live site until `online` is set in `site/src/data/ackeePrep.ts`. The Ackee Prep website gets its accounts and progress from the Ackee Prep server, shared with the phone app.

### Lessons
- **Index:** all grades with a full set of lessons or at least one finished lesson.
- **Grade page:** its topics. Finished lessons are links. Other topics are listed as plain text under "Also covered in tutoring", with a booking link.
- **Lesson page:** goal, explanation, worked example, practice, worksheet download, and links to the previous and next lessons.

### Worksheets
List grouped by grade, with a grade filter. Each item shows its topic, number of problems, and links for the worksheet and the answer key. No sign-in needed.

### Tutoring
Who it suits, what happens in a session, prices, reviews, and common questions. Prices state the length, currency, and what is included. The main action is "Book a session".

### Book
Session summary, price, and cancellation policy first, then the calendar. Include a contact link in case the calendar does not load.

### About
Real background, teaching approach, and photo, all from `questions.md`.

### Account
- **Signed out:** sign in, create an account, reset password.
- **Signed in:** each child's nickname, grade, recent practice, and badges, plus "Continue practising".
- **Settings:** add, edit, or remove a child; download data; delete account. Closed accounts are reopened at `/restore/`.

## Code folders

```
DanielsMathTutorials/
├── CLAUDE.md
├── docs/
├── public_html/                  Old site, reference only
└── site/                         New site
    ├── astro.config.mjs
    ├── package.json
    ├── .env.example              Names of settings, no values
    ├── public/                   Copied to the site unchanged
    │   ├── .htaccess
    │   ├── favicon.svg
    │   ├── robots.txt
    │   └── worksheets/           Generated PDFs
    ├── scripts/
    │   └── make-worksheets.ts    Builds PDFs from lesson files
    ├── supabase/
    │   ├── migrations/           Database tables and access rules
    │   └── functions/
    │       └── delete-account/
    ├── src/
    │   ├── content.config.ts     Defines what a valid lesson or review is
    │   ├── content/
    │   │   ├── lessons/          e.g. grade-3/fractions.mdx
    │   │   └── reviews/          One file per real review
    │   ├── data/
    │   │   ├── business.ts       Contact details, prices, hours, booking link
    │   │   └── grades.ts         Grades and topics
    │   ├── layouts/
    │   │   ├── BaseLayout.astro
    │   │   └── LessonLayout.astro
    │   ├── components/
    │   │   ├── Header.astro
    │   │   ├── Footer.astro
    │   │   ├── GradePicker.astro
    │   │   ├── BookingEmbed.astro
    │   │   ├── practice/         React practice questions
    │   │   └── account/          React account screens
    │   ├── lib/
    │   │   ├── check-answer.ts
    │   │   ├── progress.ts
    │   │   └── supabase.ts
    │   ├── pages/                Matches the site map
    │   └── styles/
    │       ├── tokens.css
    │       └── global.css
    └── tests/
        ├── check-answer.test.ts
        └── content.test.ts
```

Business details live only in `src/data/business.ts`, so a price or phone number is changed in one place.

## Every page needs

- Its own title and description, and one main heading
- A share image and canonical address, once the web address is known
- To be listed in the sitemap, except account pages
- Readable content with JavaScript off, except booking, practice, and accounts

## Server settings

The old `.htaccess` sends every unknown address to the home page and lets the CDN hold pages for a week. Do not copy it. The new one must:

- show `404.html` for unknown addresses, with a real 404 status
- send visitors to the HTTPS version
- keep files in `/_astro/` for a year, since their names change with their content
- make browsers and the CDN recheck HTML pages, so updates appear promptly

The old site had no separate page addresses, so no redirects are needed.
