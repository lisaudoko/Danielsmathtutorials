export type Result = 'correct' | 'incorrect' | 'unanswered';

export interface Fraction {
  numerator: number;
  denominator: number;
}

function parseWhole(input: string): number | null {
  const text = input.trim();
  if (!/^-?\d+$/.test(text)) return null;
  const value = Number(text);
  return Number.isSafeInteger(value) ? value : null;
}

/** Compares fractions exactly, so equivalent fractions such as 6/8 and 3/4 match. */
export function checkFraction(numerator: string, denominator: string, answer: Fraction): Result {
  const top = parseWhole(numerator);
  const bottom = parseWhole(denominator);
  if (top === null || bottom === null || bottom === 0) return 'unanswered';
  return BigInt(top) * BigInt(answer.denominator) === BigInt(answer.numerator) * BigInt(bottom)
    ? 'correct'
    : 'incorrect';
}
