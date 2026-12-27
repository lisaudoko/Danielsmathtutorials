# Ackee Prep: rules for this project

Ackee Prep is a study app for CSEC, CAPE and A Level students in Jamaica. Many users are under 18. "Ackee Prep" is a working name.

## Current state
- `public/` is a finished static app. No build step. Scripts load in the order in `public/index.html`, `app.js` last.
- `app.js` expects `self.claude.use('sample' | 'db' | 'user')`. That object exists only inside Claude. Replace it with `public/bridge.js`, loaded before `app.js`, which offers the same three calls but talks to our server.
- Progress lives in one JSON object, `st` in `app.js`. Plan and question counts in `st` are for testing only. On the real site the server owns them.

## Stack
Node with Express, Postgres, Stripe Checkout, the Claude API, sessions in secure cookies. Keep the static front end. Do not rewrite it in a framework.

## Rules that must never be broken
1. Prices, plan, question balance and bookings are decided on the server. Ignore any amount sent by the browser.
2. Secrets stay in environment variables. Nothing secret in `public/`.
3. Add credits or Premium only from a verified Stripe webhook, once per event id. Never from the success page.
4. Take one question from the balance in the same database transaction that starts the AI call. Give it back if the call fails.
5. `prem.js` is paid content. Serve it only to signed-in Premium users, from outside `public/`.
6. Daniel is a real person. The AI is "Daniel's AI assistant". It never speaks as Daniel.
7. No tutor or student sees the other's phone, email or address.
8. Live tutoring is for STEM subjects only, by request only. A parent or guardian account approves and pays before a tutor is asked to work.
9. Collect the least data possible about students: first name, level, subjects. No school name, photo or address.
10. Never add real past paper questions. All questions are original.
11. Card details never touch our server. Use Stripe Checkout.

## Style
Plain English, short sentences. Works at 390 px wide with no sideways scrolling. Buttons at least 44 px tall. Light and dark mode.

## Before you say a task is done
Run these from `public/`:
- `node ../checks/t2.js`
- `node ../checks/dump.js && python3 ../checks/solve.py && python3 ../checks/solve2.py`
Then open the app at phone width and test the change.
