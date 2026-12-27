# Daniel's Math Tutorials

A website for a math tutoring business serving kindergarten to college. People book and pay for tutoring, use free resources, and will later subscribe for premium videos. It should stay very similar to the original site, but look mature and official.

## Read before working

| File | Read it when |
|---|---|
| `docs/questions.md` | Starting any phase. Holds the owner's answers, and the default to use where there is no answer yet |
| `docs/build-plan.md` | Always. Says what to build next and how to tell it is finished |
| `docs/site-structure.md` | Adding or changing a page, link, or folder |
| `docs/features.md` | Working on booking, lessons, worksheets, or accounts |
| `docs/content.md` | Writing any words, lessons, or problems |
| `docs/design.md` | Changing how anything looks |

## Folders

- `public_html/` is the old Hostinger Horizons export, compiled only. Use it as reference. Never edit or delete it.
- `site/` is the new website. All new code goes here. The owner starts the live preview with `Start Preview.cmd`, at http://localhost:4321/.
- `docs/` is the plan. If a decision changes, update the relevant file in the same piece of work.

## Technology

- Astro with TypeScript, producing static files that run on ordinary Hostinger hosting
- React only for interactive parts: practice questions and account screens
- Supabase for sign-in, saved progress, and checking who may see premium content
- Stripe for subscriptions
- Cal.com embed with Stripe for booking and payment
- Plain CSS using the variables in `site/src/styles/tokens.css`

Do not add another framework, UI library, or paid service without asking the owner.

## Commands

Run inside `site/` once phase 1 has created it:

- `npm run dev`: preview locally
- `npm run check`: type and content checks
- `npm test`: answer checking and content tests
- `npm run build`: create `site/dist/`, whose contents are uploaded to Hostinger

## Rules

1. **Never invent facts about the business.** The old site's "500+ students", "10+ years", "50+ topics", "95% success rate", "hundreds of students" and "within 24 hours" were placeholders. Do not reuse them. The same goes for reviews, qualifications, and prices.
2. **Never show success unless it happened.** The old booking form thanked people but sent nothing. Every form needs a real destination and a visible error state.
3. **Nothing unfinished goes public.** In the preview, an unfinished page carries a `draft` notice and its form is switched off. Before launch, finish it or remove it.
4. **Check every math answer** by working it independently of the answer key. A wrong key is the worst bug this site can have.
5. **Collect as little about children as possible.** Follow the accounts section of `docs/features.md` exactly.
6. **Keep secrets out of the code.** Only Supabase's public browser key may appear in the site. Never use its service-role key or a Stripe secret key there.
7. **Ask before** publishing, taking real payments, signing up for services, or spending money.

## Working method

1. Find the first unfinished item in `docs/build-plan.md`. The owner wants to guide each page, so ask about that page before finishing it.
2. Check `docs/questions.md` for anything that affects it.
3. Build it, then run `check`, `test`, and `build`.
4. Look at the result in a browser at phone width (375px) and desktop width.
5. Tick the item, and tell the owner in plain language what changed and what you need from them.

The owner may not be a programmer. Explain choices without jargon and give exact steps for anything they must do themselves.
