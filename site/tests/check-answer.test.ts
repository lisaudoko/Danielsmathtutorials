import { describe, expect, it } from 'vitest';
import { checkFraction } from '../src/lib/check-answer';

const threeQuarters = { numerator: 3, denominator: 4 };

describe('checkFraction', () => {
  it.each([['3', '4'], [' 3 ', '4'], ['6', '8'], ['-3', '-4']])('accepts %s/%s', (n, d) => {
    expect(checkFraction(n, d, threeQuarters)).toBe('correct');
  });

  it.each([['1', '4'], ['4', '3'], ['0', '4'], ['-3', '4']])('rejects %s/%s', (n, d) => {
    expect(checkFraction(n, d, threeQuarters)).toBe('incorrect');
  });

  it.each([['', ''], ['3', ''], ['three', '4'], ['3', '0'], ['1.5', '2']])('treats "%s"/"%s" as unanswered', (n, d) => {
    expect(checkFraction(n, d, threeQuarters)).toBe('unanswered');
  });
});
