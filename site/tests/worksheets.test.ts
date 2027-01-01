// Works every worksheet answer out a second way, from the question's own numbers.
// The worksheets are private, so this is skipped on a computer without them.
import { describe, expect, it } from 'vitest';
import { courseGrades } from '../scripts/worksheet-format.mjs';
import { courses, unitId } from '../src/data/courses';
import { judge, read } from '../src/lib/expression';
import { plainNumber } from '../src/lib/plain-number';

// Empty on a computer without the private folder.
const sheets = import.meta.glob<{ default: any }>('../../private/worksheets/*/*.mjs', { eager: true });
const files = Object.keys(sheets).map((path) => path.split('/').slice(-2).join('/'));

const at = (text: string, values: Record<string, number> = {}) => read(text).value(values);
/** The value of an expression with no letters in it. "inf" is infinity. */
const number = (text: string | number) => (typeof text === 'number' ? text : text === 'inf' ? Infinity : at(text));
const variableOf = (text: string) => [...read(text).variables].find((name) => name !== 'C') ?? 'x';

/** Tanh-sinh quadrature, which copes with ends that shoot up, and infinite ranges. */
function integrate(text: string, from: number, to: number): number {
  const f = read(text);
  const name = variableOf(text);
  const value = (x: number) => f.value({ [name]: x });
  if (text.includes('|')) {
    // A corner in the middle needs many small steps instead.
    const n = 200_000;
    const step = (to - from) / n;
    let total = 0;
    for (let i = 0; i < n; i++) total += value(from + (i + 0.5) * step);
    return total * step;
  }
  let total = 0;
  const h = 0.01;
  for (let t = -4.5; t <= 4.5; t += h) {
    const u = (Math.PI / 2) * Math.sinh(t);
    const du = (Math.PI / 2) * Math.cosh(t);
    let x: number;
    let weight: number;
    if (to === Infinity) {
      x = from + Math.exp(u);
      weight = Math.exp(u) * du;
    } else {
      // Measured from the nearer end, so a point never lands on the end itself.
      const half = (to - from) / 2;
      const edge = half * 2 / (1 + Math.exp(2 * Math.abs(u)));
      x = u < 0 ? from + edge : to - edge;
      weight = (half * du) / Math.cosh(u) ** 2;
    }
    const y = value(x);
    if (Number.isFinite(y * weight)) total += y * weight * h;
  }
  return total;
}

const samples = [-2.3, -0.9, -0.4, 0.3, 0.7, 1.4, 2.1, 3.2];

function near(got: number, want: number, slack: number) {
  expect(Math.abs(got - want), `got ${got}, expected ${want}`).toBeLessThan(slack * Math.max(1, Math.abs(want)));
}

/** Compares two expressions wherever both have a value. */
function same(a: string, b: (v: Record<string, number>) => number, also: Iterable<string> = []) {
  const answer = read(a);
  const names = [...new Set([...answer.variables, ...also])];
  let compared = 0;
  for (const [i, x] of samples.entries()) {
    const values = Object.fromEntries(names.map((name, j) => [name, name === 'n' ? i + 1 : samples[(i + 3 * j) % samples.length]]));
    if (!names.length) values.x = x;
    const [got, want] = [answer.value(values), b(values)];
    if (!Number.isFinite(got) || !Number.isFinite(want)) continue;
    compared++;
    near(got, want, 1e-5);
  }
  expect(compared, `nothing to compare for ${a}`).toBeGreaterThan(0);
}

function verify(check: any[], answer: string) {
  const [kind, text, ...rest] = check;
  if (kind === 'val') {
    const [low, high] = rest as number[];
    const other = read(text);
    same(answer, (v) => {
      const inside = high === undefined || Object.values(v).every((value) => value >= low && value <= high);
      return inside ? other.value(v) : NaN;
    }, other.variables);
  } else if (kind === 'int') {
    near(at(answer), integrate(text, number(rest[0]), number(rest[1])), 1e-6);
  } else if (kind === 'sum') {
    const [start, terms = 200_000] = rest as number[];
    const term = read(text);
    let total = 0;
    for (let n = start; n < start + terms; n++) {
      const value = term.value({ n });
      if (Number.isFinite(value)) total += value;
    }
    near(at(answer), total, 1e-4);
  } else if (kind === 'lim') {
    near(at(answer), at(text, { [variableOf(text)]: rest[0] }), 1e-4);
  } else if (kind === 'zero') {
    near(at(text, { [variableOf(text)]: at(answer) }), 0, 1e-8);
  } else if (kind === 'd') {
    // ['d', f] says the answer is f′. For an integral, ['d', answer, integrand].
    const [f, g] = rest.length ? [text, rest[0]] : [text, answer];
    const primitive = read(f);
    const name = variableOf(f);
    same(g, (v) => {
      const x = v[name] ?? v.x;
      const h = 1e-6;
      return (primitive.value({ ...v, [name]: x + h, C: 0 }) - primitive.value({ ...v, [name]: x - h, C: 0 })) / (2 * h);
    });
  } else if (kind === 'df') {
    // On a choice, ['df', f] says the option is f′.
    verify(['d', text], answer);
  } else throw new Error(`Unknown check ${kind}`);
}

/** Choices are written the way the page shows them, so turn them into plain math. */
function plain(option: string) {
  // A number with a unit, such as "1,020" or "353 apples".
  const counted = /^\$?(\d[\d,]*)( [a-z ]+)?$/i.exec(option);
  if (counted) return counted[1].replaceAll(',', '');
  option = option.replace(/ (cm³\/s|cm²\/s|m²\/s|m\/s²|m\/s|cm\/s|rad\/s|g\/day|km\/h|thousand dollars|square units|square feet|units|inches|minutes|dm³|cm³|cm²|m²|cm|m|L)$/, '');
  return option.replace(/\^\{([^}]*)\}/g, '^($1)').replace(/ (dx|meters|liters|milligrams?|mg|km|J|ft|g|kg|mg\/L|thousand)$/, '').replace(/^\$/, '').replace(/ (ft|km|J)$/, '');
}

describe.skipIf(!files.length)('worksheet answers', () => {
  for (const [path, { default: unit }] of Object.entries(sheets)) {
    const file = path.split('/').slice(-2).join('/');
    it(file, () => {
      const ids = new Set<string>();
      for (const section of unit.sections) {
        if (section.kind === 'quiz') expect(section.questions).toHaveLength(8);
        for (const q of section.questions) {
          const where = `${file} ${q.id}`;
          expect(ids.has(q.id), `${where} is used twice`).toBe(false);
          ids.add(q.id);
          try {
            if (q.kind === 'choice') {
              expect(new Set(q.options).size).toBe(q.options.length);
              expect(q.answer).toBeGreaterThanOrEqual(0);
              expect(q.answer).toBeLessThan(q.options.length);
              if (!q.check) continue;
              // The right option must pass the check. Words and formulas in words are skipped.
              const right = plain(q.options[q.answer]);
              try { read(right); } catch { continue; }
              // On a choice, ['d', f] means the option is an antiderivative of f.
              const checkFor = (option: string) => (q.check[0] === 'd' ? ['d', option, q.check[1]] : q.check);
              verify(checkFor(right), right);
              // And no other option may pass it, or the question has two right answers.
              for (const [i, other] of q.options.entries()) {
                if (i === q.answer) continue;
                let passes = true;
                try { verify(checkFor(plain(other)), plain(other)); } catch { passes = false; }
                expect(passes, `"${other}" also passes`).toBe(false);
              }
            } else {
              for (const part of q.parts ?? [q]) {
                if (q.plain) expect(plainNumber(part.answer), 'key is not a plain number').not.toBeNull();
                verify(part.check, part.answer);
                // The key itself, typed by a student, must be marked correct.
                expect(judge(part.answer, part.answer, q.kind === 'anti' ? 'antiderivative' : 'exact', q.range), 'key is not accepted').toBe('correct');
              }
            }
          } catch (error) {
            throw new Error(`${where}: ${(error as Error).message}`);
          }
        }
      }
    });
  }
});

describe('courses with worksheets', () => {
  const listed = courses.filter((course) => course.worksheets);
  it('give the database the same grade as the website', () => {
    expect(courseGrades).toEqual(Object.fromEntries(listed.map((course) => [course.slug, course.grade])));
  });
  it.skipIf(!files.length)('have a worksheet for every unit', () => {
    for (const course of listed) {
      for (const unit of course.units) expect(files).toContain(`${course.slug}/${unitId(unit)}.mjs`);
    }
  });
});

describe('judge', () => {
  it('accepts any equivalent form', () => {
    expect(judge('π/4', 'pi/4')).toBe('correct');
    expect(judge('x⁴ + C', 'x^4 + C', 'antiderivative')).toBe('correct');
    expect(judge('(x^4)+7+c', 'x^4 + C', 'antiderivative')).toBe('correct');
    expect(judge('ln|x-1|/2 + 4.5ln|x+3| + C', 'ln|x-1|/2 + 9ln|x+3|/2 + C', 'antiderivative')).toBe('correct');
    expect(judge('2x√(1+x²)', '2x sqrt(1+x^2)')).toBe('correct');
    expect(judge('e^{x³}/3 + C', 'e^(x^3)/3 + C', 'antiderivative')).toBe('correct');
  });
  it('keeps a power outside a function bracket', () => {
    expect(at('sin(x)^2', { x: 2 })).toBeCloseTo(Math.sin(2) ** 2);
    expect(at('sin x^2', { x: 2 })).toBeCloseTo(Math.sin(4));
    expect(at('sin^2 x', { x: 2 })).toBeCloseTo(Math.sin(2) ** 2);
  });
  it('keeps to the range the question gives', () => {
    expect(judge('sqrt(4t^2+4t^4)', '2t sqrt(1+t^2)', 'exact', [0, 10])).toBe('correct');
    expect(judge('sqrt(4t^2+4t^4)', '2t sqrt(1+t^2)')).toBe('incorrect');
  });
  it('can insist on a finished number', () => {
    expect(plainNumber('1,020')).toBe('1020');
    expect(plainNumber(' 3 / 4 ')).toBe('3/4');
    expect(plainNumber('50+40')).toBeNull();
    expect(plainNumber('6*7')).toBeNull();
  });
  it('says what is wrong', () => {
    expect(judge('x^4', 'x^4 + C', 'antiderivative')).toBe('needs-c');
    expect(judge('0.333', '1/3')).toBe('not-exact');
    expect(judge('x^5 + C', 'x^4 + C', 'antiderivative')).toBe('incorrect');
    expect(judge('3+', '3')).toBe('unreadable');
    expect(judge('', '3')).toBe('unreadable');
  });
});
