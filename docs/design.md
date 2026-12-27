# Design

## Direction

A professional learning platform with the clarity of Khan Academy: white space, flat surfaces, a simple top bar, scannable course lists, and one obvious action. Take the feel only. Never copy Khan Academy's logo, wording, illustrations, green and blue scheme, or exact layouts.

What makes it ours: water colors, the round graph logo, and layered sine waves (`Waves.astro`), which are both water and math. Color gets deeper as the math gets more advanced.

The owner asked for blue, green and other water colors, and for no purple. They have also rejected a plain graph-paper design ("awful") and a cartoon one ("childish"). Avoid emoji, cartoons, and rows of icon cards.

## Colors

`site/src/styles/tokens.css` is the source of truth.

- `--accent` (deep teal) is for buttons and links. `--night` (deep ocean) is for the top of Home, the sign-up side panel, and the footer.
- `--aqua` is for the main button on dark backgrounds, with dark text.
- `--tint` separates full-width sections. Use waves for at most two section edges on a page.
- Grade colors live in `GradeTiles.astro`. White text must stay readable on them.
- Right and wrong always have words as well as color.
## Type

- One family: Public Sans, hosted on the site. Headings use weight 700.
- Body text 17px, line height 1.6, lines no longer than about 65 characters.
- Practice questions 22px or larger.
- Write fractions and equations as proper math, readable by screen readers. Do not use images of equations.

## Layout

- Design for a 375px phone first. Nothing scrolls sideways except wide tables inside their own panel.
- Left-align text, including page titles.
- Buttons and inputs are at least 44px tall.
- One main button per section.

## Practice questions

Show one question at a time beside its diagram, with the answer field, a "Check answer" button, and progress such as "Question 3 of 8". Feedback appears directly under the answer and does not move the question.

## Motion and pictures

- Move things only to explain math or confirm an action, and respect reduced-motion settings.
- Draw diagrams as SVG with text descriptions.
- The two classroom photos come from the original site. Never describe the people in them as Daniel or his students.

## Accessibility

Meet WCAG 2.2 AA. Everything works by keyboard with a visible focus outline, every field has a label, and pages remain usable at 200% zoom.

## Learning pages

Duolingo was only a starting idea. Keep our own look: flat cards beside a stream of water, a dark blue menu, and no chunky 3D buttons, mascots, or speech bubbles.

## Light and dark

Every color that changes between light and dark is in `site/src/styles/tokens.css`. Use `var(--paper)` for backgrounds, never `#fff`, and `var(--on-accent)` for words on an accent color. White is only for words on `--night`. The site follows the device until someone uses the switch.
