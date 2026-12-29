# Daniel Tutorial PEP: notes for Claude Code

PEP study site for Grades 4, 5 and 6, for families in Jamaica. Express server, PostgreSQL, plain JavaScript pages. No build step.

- `npm start` runs it. `npm test` must pass before every push.
- `server.js` accounts, sessions, progress. `db.js` uses DATABASE_URL, or a local PGlite database in ./data when it is missing.
- `public/progress.js` is shared by the browser and the server. All results are small validated operations; never accept a whole progress record from the browser.
- `public/maths.js`, `language.js`, `ability.js` hold lessons and questions. `theme(id, name, lesson, skills)`. Each skill has a key, a name, a level (3 = top score) and a function that builds a question. Changing a key loses children's history for that skill.
- `extra.js` more questions and passages. `how.js` the method for each skill. `more.js` extra teaching. `tests.js` the 5 numbered tests per paper, which are the same for everyone. Any change to questions changes the numbered tests, so add new questions between exam seasons.
- `gen.js` word-bank generators. `grade4.js`, `grade5.js` the other grades. `papers.js` the papers and dates for each grade, official paper links and videos; `useGrade(g)` switches the page to one grade. `tasks.js` written tasks (also used by the server). `work.js` quizzes, notes, official papers, tasks, requests to Daniel, tutor pages, offline.
- `sw.js` keeps the site files for offline study. The server adds the file list. Never cache `/api`.
- Script order in index.html matters: papers.js after the grades and before tests.js; work.js last (it starts the page).
- `rewards.js` points, parishes and badges, worked out from results. `plans.js` plans, prices and AI allowances. `jobs.js` weekly summary and reminder emails, run by the server every ten minutes and sent once.
- `public/config.js` is only for the preview page. The server replaces it.

Plans and places: `parents.plan` and `seats` (paid children). Each child has a separate AI allowance. One device at a time for each child. Paid places cannot be given a new name after 14 days.
Requests to Daniel (`public/requests.js`, table `requests`): only a parent can make one. Kinds: ask, task, live. Status: pay, open, set (live session confirmed), done, off. The server works out the price, and refuses a request if the price the parent saw is different. An unpaid live time is held for 24 hours. Payments and refunds are marked by hand on the tutor pages.
Tutors have their own logins and see only a child's first name, grade, weakest topics, the parent's note and any written task that was sent.

Rules
- The parent owns the account. Children have a username and password, and never an email address, photo, school or birth date.
- Every child query must also check parent_id. Keep the tests that prove one family cannot reach another.
- Escape names with `esc()`.
- Never copy Ministry past papers or other people's questions. Link to the Ministry instead. All passages here are original.
- Never name a high school anywhere in the site, and never state a cut-off score. None is published. 380 is our own suggested goal.
- The AI assistant is off for each child until a parent turns it on. It is never offered in a mock exam. Never send a child's name to it. Its rules are in `public/assistant.js`, including the SafeSpot helpline (check the numbers each year). Always call it "Daniel's AI assistant", because Daniel is a real person.
- The server counts AI questions (`/api/ask`). The limits on Tests 2 to 5, notes and offline study are only in the browser, because the questions are public files.
- Login limits are kept in memory. Before running more than one server, move them to the database.
- Plain English for ages 9 to 12. Standard Jamaican (British) spelling.

Facts to check each year: exam dates, papers sat, number of questions and time (2027 pages use the 2026 format), placement weights (Grade 4 10%, Grade 5 20%, Grade 6 70%).

Ideas not built: online payments (connect them to `parents.plan`, `seats`, `plan_until` and `kids.ai_extra` through a signed webhook), Science and Social Studies, email address checks at sign-up.
