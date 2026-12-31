# Questions for the owner

Write your answer after "Answer:". Short answers are fine. Until one is filled in, Claude uses the default.

## Already decided

- The name is Daniel's Math Tutorials, with an s. The web address is danielsmathtutorials.com.
- Rebuild the site cleanly, reusing the useful parts of the old one.
- Families choose a time and pay when booking.
- Include worksheets, lessons with practice, student accounts, prices, and reviews.
- The old site's statistics were placeholders and must not be used.
- The site also serves college students, so it must look mature and official.
- It stays very similar to the original site and has multiple pages.
- Login, user management, paid subscription tiers, and premium videos come later. The owner will guide each page.

## Needed before the Plans page can go live

**16. Which tiers do you want, what does each include, and what does each cost?** Monthly, yearly, or both? Is there a free trial?
Default: the placeholders in `site/src/data/plans.ts`.
Answer: Free, Pro, and Premium. Pro and Premium are monthly or yearly, in USD, through Stripe. Free includes all reading lessons with the quiz at the end. Videos and tutoring features are Pro and Premium only. Pro is $12.99 a month or $120.99 a year. Premium is $19.99 a month or $199.99 a year. Other features are still to come.

**17. Where are your videos now, and roughly how many are there and how long?**
Default: no video service is chosen.
Answer:

**18. Which college courses do you tutor?** For example Statistics, Calculus I to III, Linear Algebra.
Default: say "college math courses" without listing any.
Answer:

## Needed before tutoring pages can go live

**1. What do you charge, for how long, and in what currency?**
Default: build the page, but keep it unpublished.
Answer: $9.99 per 30-minute session, in US dollars. Pro members get 12% off ($8.79) and Premium members 24% off ($7.59).

**2. Is tutoring online, in person, or both? If in person, where?**
Default: online.
Answer: Online only.

**3. Which days and hours are you available, and in which time zone?**
Default: none. Booking stays switched off.
Answer:

**4. What is your cancellation and refund policy?**
Default: none. Booking stays switched off.
Answer: Plans are not refunded. Tutoring: a full refund if cancelled at least 24 hours before the session starts. No refund for later cancellations, missed sessions or lateness. If the tutor cancels, the family chooses a refund or a new time. An adult must be there for a student under 18. A login is needed to send a request, at most one every 15 minutes.

**5. What email address, and phone number if any, should appear publicly?**
Default: none is published.
Answer: daniel@danielsmathtutorials.com. No phone number for now.

## Needed before the About page can go live

**6. Who does the tutoring, and what is their real background?** Include experience, qualifications, and why they teach. Is the old story about finding math hard at school true?
Default: describe how the tutoring works and make no personal claims.
Answer: Daniel Udoko. An honors student in electrical engineering at Penn State who started college full time at 14 and has tutored elementary through college students for several years. The full wording is on the About page.

**7. Do you have a photo of the tutor you would like to use?**
Default: no photo. Do not use a stock photo as if it were the tutor.
Answer: Yes, supplied by the owner. It is `site/src/assets/daniel.png`, shown on the About and Book Tutoring pages.

**8. Do you have real reviews and permission to publish them?**
Default: leave the reviews section off the site.
Answer:

## Needed before accounts can go live

**9. Which country are you in, and where do your students live?** This decides which children's privacy rules apply.
Default: plan for United States rules, which include COPPA for children under 13.
Answer: United States, for both the owner and students. The business is in Pennsylvania, and its legal name is Daniel's Math Tutorials.

**10. Are you happy with parent-owned accounts?** A parent signs in and adds each child by nickname and grade. Children have no email or password of their own.
Default: yes.
Answer:

## Helpful at any time

**11. What is your web address, and is the old site live on it now?**
Answer:

**12. Which grades do most of your students come from?** These get full lessons first.
Default: Grades 3, 4, and 5.
Answer:

**13. Which curriculum do your students follow?**
Default: the grade and topic list in `content.md`, using US terms and spelling.
Answer:

**14. Do you have a logo or colors you want to keep?**
Default: use `design.md`.
Answer:

**15. What monthly budget do you have for services?**
Default: start on free plans and ask before any upgrade.
Answer:
