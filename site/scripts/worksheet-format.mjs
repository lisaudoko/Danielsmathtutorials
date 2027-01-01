// Short forms for writing worksheets in private/worksheets/<course>/<unit>.mjs.
// The last argument of n() and c() is a check: a second way to reach the answer,
// which the tests work out numerically. See tests/worksheets.test.ts.

/** The grade of each course that has worksheets, as in src/data/courses.ts. */
export const courseGrades = { 'grade-3': 'grade-3', 'calculus-1': 'college', 'calculus-2': 'college' };

/** A worksheet as the website receives it. The checks are for our tests only. */
export const publish = (sheet) => JSON.parse(JSON.stringify(sheet, (key, value) => (key === 'check' ? undefined : value)));

/**
 * A typed answer. When the question only holds for some values, such as t ≥ 0,
 * write the check as ['val', expression, lowest, highest] so grading keeps to them.
 */
export const n = (id, q, answer, check, solution) => ({ id, q, kind: 'exact', answer, check, solution, ...(check[0] === 'val' && check.length === 4 ? { range: [check[2], check[3]] } : {}) });
/**
 * A typed number that must be worked out first: 90 is accepted, 50+40 is not.
 * Use it whenever the question itself could be typed back as the answer.
 */
export const w = (id, q, answer, check, solution) => ({ id, q, kind: 'exact', plain: true, answer, check: ['val', check], solution });
/** Several such numbers, each written as [label, answer, check]. */
export const ws = (id, q, parts, solution) => ({ ...m(id, q, parts.map(([label, answer, check]) => [label, answer, ['val', check]]), solution), plain: true });

/** An indefinite integral. The tests differentiate the answer and compare it with the integrand. */
export const a = (id, q, integrand, answer, solution) => ({ id, q, kind: 'anti', answer, check: ['d', answer, integrand], solution });
/** Multiple choice. `right` is the position of the correct option, counting from 0. */
export const c = (id, q, options, right, solution, check) => ({ id, q, kind: 'choice', options, answer: right, solution, check });
/** Several typed answers to one question, each written as [label, answer, check]. */
export const m = (id, q, parts, solution) => ({ id, q, kind: 'parts', parts: parts.map(([label, answer, check]) => ({ label, answer, check })), solution });

export const practice = (title, questions) => ({ kind: 'practice', title, questions });
/** A mastery quiz. The first three questions test skill, the next three concepts, the last two application. */
export const quiz = (title, questions) => ({
  kind: 'quiz', title,
  questions: questions.map((question, i) => ({ ...question, tag: i < 3 ? 'Skill' : i < 6 ? 'Concept' : 'Application' })),
});
export const clinic = (title, ideas, examples, questions) => ({ kind: 'clinic', title, ideas, examples, questions });
