# Content

## Voice

- **To students:** friendly, short, and direct. "Split the shape into 4 equal parts."
- **To parents:** clear and specific about what they get and what it costs.
- Match reading level to grade. For Kindergarten to Grade 2, assume an adult is reading along.
- Never call a problem "easy" or "simple". It discourages a child who is stuck.
- Praise the work, not the child: "You found a common denominator", not "You're a genius".
- No emoji in headings or buttons, and at most one exclamation mark per page.
- Do not promise grades or results.

## Lesson format

Each lesson takes about 10 to 15 minutes:

1. **Key ideas:** an opening question, three ideas and usually a picture
2. **Worked examples:** three pages, one example each, with every step shown
3. **Common mistake:** one page with a real error and how to fix it
4. **Quiz:** 4 questions, with a hint for every wrong option and a score
5. **Recap:** the main points, then 4 paper problems with answers to reveal

Students move with Back, Next, or the numbered pages at the top.

The file format is described by the types in `site/src/lib/lessons.ts`. Use `private/lessons/grade-3/1-1.json` as the model. Lessons are members-only, so never put them inside `site/`. See `features.md`.

## Checking a lesson

- [ ] Every answer worked again without looking at the key
- [ ] Every number, choice, and fraction answer tested in the practice tool
- [ ] Only one multiple-choice option is correct
- [ ] Wrong options reflect real mistakes
- [ ] Hints help without giving the answer
- [ ] Diagrams match the numbers and have text descriptions
- [ ] The owner has read and approved it

Claude may draft lessons, but the owner approves each one before launch.

## Grades and topics

Carried over from the old site. Write the first-choice grades from `questions.md` first.

| Grade | Topics |
|---|---|
| Kindergarten | Counting 1-20; Shapes and Colors; Simple Addition (1-10); Simple Subtraction (1-10); Comparing Sizes; Patterns and Sorting |
| Grade 1 | Counting to 100; Addition and Subtraction (1-20); Place Value (Tens and Ones); Measurement Basics; Telling Time (Hour); Money Recognition |
| Grade 2 | Addition and Subtraction (1-100); Skip Counting; Introduction to Multiplication; Place Value (Hundreds); Time to 5 Minutes; Measuring Length |
| Grade 3 | Multiplication Tables; Division Basics; Fractions (Halves, Thirds, Fourths); Area and Perimeter; Rounding Numbers; Word Problems |
| Grade 4 | Multi-Digit Multiplication; Long Division; Equivalent Fractions; Decimals; Angles and Geometry; Data and Graphs |
| Grade 5 | Fraction Operations; Decimal Operations; Volume and 3D Shapes; Order of Operations; Converting Units; Coordinate Planes |
| Grade 6 | Ratios and Proportions; Percentages; Integers and Number Lines; Expressions and Equations; Area and Surface Area; Statistics and Probability |
| Grade 7 | Solving Equations; Inequalities; Scale Drawings; Circle Geometry; Probability Experiments; Proportional Relationships |
| Grade 8 | Linear Equations; Functions and Graphing; Pythagorean Theorem; Volume of Cylinders and Cones; Systems of Equations; Scientific Notation |
| Grade 9 (Algebra I) | Linear Functions; Quadratic Equations; Polynomials; Factoring; Exponential Functions; Systems of Equations |
| Grade 10 (Geometry) | Proofs and Logic; Triangles and Congruence; Similarity and Proportions; Right Triangle Trigonometry; Circles and Arcs; Area and Volume |
| Grade 11 (Algebra II) | Complex Numbers; Polynomial Functions; Rational Functions; Logarithms; Sequences and Series; Conic Sections |
| Grade 12 (Pre-Calculus) | Advanced Functions; Trigonometric Functions; Polar Coordinates; Vectors and Matrices; Limits and Continuity; Introduction to Calculus |

That is 78 topics, so lessons are released a grade at a time.
