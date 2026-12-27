// Works out what someone typed into the calculator. It reads the sum itself and
// never runs it as code.

export type Angle = 'deg' | 'rad';

/** A problem with a message meant for the student. */
export class CalculatorError extends Error {}

const FUNCTIONS = ['sin⁻¹', 'cos⁻¹', 'tan⁻¹', 'sin', 'cos', 'tan', 'ln', 'log', 'abs', '√'];
const TOKEN = new RegExp(`\\s*(\\d+\\.?\\d*|\\.\\d+|${FUNCTIONS.join('|')}|Ans|π|e|[-+×÷^%()])`, 'y');

function tokenize(text: string): string[] {
  const tidy = text
    .replace(/,(?=\d{3})/g, '')
    .replace(/sqrt/gi, '√').replace(/pi/gi, 'π').replace(/ans/gi, 'Ans')
    .replaceAll('*', '×').replaceAll('/', '÷').replaceAll('−', '-')
    .trimEnd();
  const tokens: string[] = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < tidy.length) {
    const match = TOKEN.exec(tidy);
    if (!match) throw new CalculatorError('Check what you typed');
    tokens.push(match[1]);
  }
  return tokens;
}

/** Tiny leftovers from rounding, such as sin(180°) = 0.0000000000000001, are really 0. */
const settle = (value: number) => (Math.abs(value) < 1e-14 ? 0 : value);

function power(base: number, exponent: number): number {
  if (base === 0 && exponent === 0) throw new CalculatorError('0^0 is undefined');
  if (base === 0 && exponent < 0) throw new CalculatorError('Cannot divide by 0');
  if (base < 0 && !Number.isInteger(exponent)) {
    // Odd roots of negative numbers are real: (-8)^(1÷3) = -2.
    const root = Math.round(1 / exponent);
    if (Math.abs(1 / exponent - root) < 1e-9 && root % 2 !== 0) return -((-base) ** exponent);
    throw new CalculatorError('Cannot find that power of a negative');
  }
  return base ** exponent;
}

function apply(name: string, x: number, angle: Angle): number {
  const turn = angle === 'deg' ? Math.PI / 180 : 1;
  switch (name) {
    case 'sin': return settle(Math.sin(x * turn));
    case 'cos': return settle(Math.cos(x * turn));
    case 'tan':
      if (settle(Math.cos(x * turn)) === 0) throw new CalculatorError('Undefined at this angle');
      return settle(Math.tan(x * turn));
    case 'sin⁻¹':
    case 'cos⁻¹':
      if (Math.abs(x) > 1) throw new CalculatorError('Use a number from −1 to 1');
      return (name === 'sin⁻¹' ? Math.asin(x) : Math.acos(x)) / turn;
    case 'tan⁻¹': return Math.atan(x) / turn;
    case 'ln':
    case 'log':
      if (x <= 0) throw new CalculatorError('Logs need a positive number');
      return name === 'ln' ? Math.log(x) : Math.log10(x);
    case 'abs': return Math.abs(x);
    default:
      if (x < 0) throw new CalculatorError('No real square root');
      return Math.sqrt(x);
  }
}

export function calculate(text: string, angle: Angle, previous = 0): number {
  const tokens = tokenize(text);
  let at = 0;
  const unfinished = () => new CalculatorError('Finish or check the problem');

  function sum(): number {
    let value = product();
    while (tokens[at] === '+' || tokens[at] === '-') value = tokens[at++] === '+' ? value + product() : value - product();
    return value;
  }

  function product(): number {
    let value = signed();
    for (;;) {
      const next = tokens[at];
      if (next === '÷') {
        at++;
        const divisor = signed();
        if (divisor === 0) throw new CalculatorError('Cannot divide by 0');
        value /= divisor;
      } else if (next === '×') {
        at++;
        value *= signed();
      } else if (next !== undefined && !/^[-+^%)]$/.test(next)) {
        value *= signed(); // 2π and 3(4 + 1) mean multiply.
      } else return value;
    }
  }

  // The minus comes after the power, so -3^2 is -9.
  function signed(): number {
    if (tokens[at] === '-') { at++; return -signed(); }
    if (tokens[at] === '+') { at++; return signed(); }
    let base = single();
    while (tokens[at] === '%') { at++; base /= 100; }
    if (tokens[at] !== '^') return base;
    at++;
    return power(base, signed());
  }

  function single(): number {
    const token = tokens[at++];
    if (token === undefined) throw unfinished();
    if (/^[\d.]/.test(token)) return Number(token);
    if (token === 'π') return Math.PI;
    if (token === 'e') return Math.E;
    if (token === 'Ans') return previous;
    if (token === '(') return inside();
    if (FUNCTIONS.includes(token)) {
      if (tokens[at] !== '(') return apply(token, single(), angle); // √9 and sin 30
      at++;
      return apply(token, inside(), angle);
    }
    throw unfinished();
  }

  /** The rest of a pair of parentheses. The last ones may be left open. */
  function inside(): number {
    const value = sum();
    if (tokens[at] === ')') at++;
    else if (at < tokens.length) throw unfinished();
    return value;
  }

  const value = sum();
  if (at < tokens.length) throw unfinished();
  if (!Number.isFinite(value)) throw new CalculatorError('Too big to show');
  return value;
}

export function show(value: number): string {
  if (value === 0) return '0';
  const exact = Number.isInteger(value) && Math.abs(value) < 1e15;
  const text = String(exact ? value : Number(value.toPrecision(12)));
  return text.replace(/e\+?(-?\d+)/, '×10^$1').replaceAll('-', '−');
}
