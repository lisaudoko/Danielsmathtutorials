// Reads the math a student types, such as "(x^3+1)^5/5 + C" or "3pi/4", and
// decides whether it equals the answer key. Two expressions are equal when they
// give the same values at many points, so any correct form is accepted.

export type Variables = Record<string, number>;
type Evaluate = (values: Variables) => number;

const functions: Record<string, (v: number) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan,
  sec: (v) => 1 / Math.cos(v), csc: (v) => 1 / Math.sin(v), cot: (v) => 1 / Math.tan(v),
  arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan, arcsec: (v) => Math.acos(1 / v),
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  ln: Math.log, log: Math.log, sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp,
};
const names = [...Object.keys(functions), 'theta', 'pi'].sort((a, b) => b.length - a.length);
const powers = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** Turns what people type, including symbols copied from the page, into one plain spelling. */
function tidy(input: string) {
  return input
    .replace(/[−–]/g, '-')
    .replace(/[·×⋅∙]/g, '*')
    .replace(/÷/g, '/')
    .replace(/π/g, ' pi ')
    .replace(/θ/g, ' theta ')
    .replace(/√/g, ' sqrt ')
    .replace(/[⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (up) => `^(${[...up].map((c) => (c === '⁻' ? '-' : powers.indexOf(c))).join('')})`)
    .replace(/\^\{([^}]*)\}/g, '^($1)')
    .replace(/[[{]/g, '(')
    .replace(/[\]}]/g, ')')
    .replace(/sin\^\(?-1\)?/gi, 'arcsin')
    .replace(/cos\^\(?-1\)?/gi, 'arccos')
    .replace(/tan\^\(?-1\)?/gi, 'arctan')
    .replace(/\basin|\bacos|\batan/gi, (name) => `arc${name.slice(1)}`);
}

function split(input: string): string[] {
  const text = tidy(input);
  const tokens: string[] = [];
  let at = 0;
  while (at < text.length) {
    const rest = text.slice(at);
    const space = /^\s+/.exec(rest);
    if (space) { at += space[0].length; continue; }
    const number = /^(\d+(\.\d*)?|\.\d+)/.exec(rest);
    const name = names.find((item) => rest.toLowerCase().startsWith(item));
    const token = number?.[0] ?? name ?? rest[0];
    if (!number && !name && !/^[a-zA-Z+\-*/^()|!]$/.test(token)) throw new Error('unreadable');
    tokens.push(token);
    at += token.length;
  }
  return tokens;
}

/** Throws when the text is not a complete expression. */
export function read(input: string): { value: Evaluate; variables: Set<string> } {
  const tokens = split(input);
  const variables = new Set<string>();
  let at = 0;
  let bars = 0;
  const peek = () => tokens[at];
  const take = (expected?: string) => {
    const token = tokens[at++];
    if (token === undefined || (expected && token !== expected)) throw new Error('unreadable');
    return token;
  };
  /** Whether the next token can start a factor, so "2x" means 2 times x. */
  const startsFactor = () => {
    const token = peek();
    return token !== undefined && (/^[\d.a-zC(]/i.test(token) || (token === '|' && bars === 0));
  };

  function sum(): Evaluate {
    let left = product();
    while (peek() === '+' || peek() === '-') {
      const sign = take() === '+' ? 1 : -1;
      const a = left;
      const b = product();
      left = (v) => a(v) + sign * b(v);
    }
    return left;
  }
  function product(): Evaluate {
    let left = signed();
    for (;;) {
      const a = left;
      if (peek() === '*' || peek() === '/') {
        const divide = take() === '/';
        const b = signed();
        left = divide ? (v) => a(v) / b(v) : (v) => a(v) * b(v);
      } else if (startsFactor()) {
        const b = power();
        left = (v) => a(v) * b(v);
      } else return left;
    }
  }
  function signed(): Evaluate {
    if (peek() === '-') { take(); const a = signed(); return (v) => -a(v); }
    if (peek() === '+') { take(); return signed(); }
    return power();
  }
  function power(): Evaluate {
    const base = factorial();
    if (peek() !== '^') return base;
    take();
    const up = signed();
    // A negative number to a fraction with an odd bottom, such as x^(1/3), is left undefined.
    return (v) => base(v) ** up(v);
  }
  function factorial(): Evaluate {
    let inner = atom();
    while (peek() === '!') {
      take();
      const a = inner;
      inner = (v) => {
        const n = a(v);
        if (!Number.isInteger(n) || n < 0 || n > 170) return NaN;
        let total = 1;
        for (let i = 2; i <= n; i++) total *= i;
        return total;
      };
    }
    return inner;
  }
  function atom(): Evaluate {
    const token = take();
    if (/^[\d.]/.test(token)) { const n = Number(token); return () => n; }
    if (token === '(') { const inside = sum(); take(')'); return inside; }
    if (token === '|') {
      bars++;
      const inside = sum();
      take('|');
      bars--;
      return (v) => Math.abs(inside(v));
    }
    if (token in functions) return call(functions[token]);
    if (token === 'pi') return () => Math.PI;
    if (token === 'e') return () => Math.E;
    if (/^([a-z]|C|theta)$/i.test(token)) {
      const name = token === 'C' || token === 'c' ? 'C' : token;
      variables.add(name);
      return (v) => v[name] ?? NaN;
    }
    throw new Error('unreadable');
  }
  /** Handles sin x, sin 2x, sin^2 x, ln|x| and sqrt(x + 1). */
  function call(apply: (v: number) => number): Evaluate {
    let raised: Evaluate | undefined;
    if (peek() === '^') { take(); raised = atom(); }
    let argument: Evaluate;
    // In sin(x)^2 the square belongs to the sine, so the bracket is read without it.
    if (peek() === '(' || peek() === '|') argument = factorial();
    else {
      argument = signed();
      // "sin 2x" takes both, and stops before another function, so "sin x cos x" is a product.
      while (peek() !== undefined && /^([\d.]|[a-z]$|C$|pi$|theta$)/i.test(peek())) {
        const a = argument;
        const b = power();
        argument = (v) => a(v) * b(v);
      }
    }
    return raised ? (v) => apply(argument(v)) ** raised(v) : (v) => apply(argument(v));
  }

  const value = sum();
  if (at !== tokens.length) throw new Error('unreadable');
  return { value, variables };
}

const spread = [-4.3, -2.7, -1.7, -1.3, -0.83, -0.57, -0.31, -0.12, 0.14, 0.33, 0.52, 0.71, 0.93, 1.17, 1.43, 1.9, 2.6, 3.7, 5.3, 7.1];
const whole = [1, 2, 3, 4, 5, 6, 7, 8];
const close = (a: number, b: number, slack = 1e-8) => Math.abs(a - b) <= slack * Math.max(1, Math.abs(b));

/**
 * `exact` compares values. `antiderivative` allows any constant difference.
 * Returns why an answer is not accepted, so the student can be told.
 */
export type Verdict = 'correct' | 'incorrect' | 'unreadable' | 'needs-c' | 'not-exact';

export function judge(typed: string, key: string, kind: 'exact' | 'antiderivative' = 'exact', range?: [number, number]): Verdict {
  if (!typed.trim()) return 'unreadable';
  const answer = read(key);
  let given: ReturnType<typeof read>;
  try {
    given = read(typed);
  } catch {
    return 'unreadable';
  }
  const unknown = [...given.variables].filter((name) => name !== 'C' && !answer.variables.has(name));
  // In an indefinite integral C is the constant. Anywhere else it is an ordinary letter.
  if (unknown.length) return 'incorrect';
  const anti = kind === 'antiderivative';
  if (!anti && given.variables.has('C') && !answer.variables.has('C')) return 'incorrect';

  const free = [...answer.variables].filter((name) => !anti || name !== 'C');
  // n and k count terms, so they only take whole numbers.
  const inRange = range ? spread.filter((x) => x >= range[0] && x <= range[1]) : spread;
  const pointsFor = (name: string) => (name === 'n' || name === 'k' ? whole : inRange);
  const points = free.length === 0 ? [0] : pointsFor(free[0]);
  let compared = 0;
  let shift: number | undefined;
  let exact = true;
  let near = true;
  for (const [i, point] of points.entries()) {
    const values: Variables = { C: 0 };
    free.forEach((name, j) => (values[name] = j === 0 ? point : pointsFor(name)[(i + 3 * j) % pointsFor(name).length]));
    const want = answer.value(values);
    if (!Number.isFinite(want) || Math.abs(want) > 1e12) continue;
    const got = given.value(values);
    if (!Number.isFinite(got)) return 'incorrect';
    compared++;
    if (anti) {
      shift ??= got - want;
      if (!close(got - shift, want, 1e-7)) return 'incorrect';
    } else {
      if (!close(got, want)) exact = false;
      if (!close(got, want, 2e-3)) near = false;
    }
  }
  if (compared < (free.length ? 4 : 1)) return 'incorrect';
  if (anti) return given.variables.has('C') ? 'correct' : 'needs-c';
  if (exact) return 'correct';
  return near && /\d\.\d/.test(typed) ? 'not-exact' : 'incorrect';
}
