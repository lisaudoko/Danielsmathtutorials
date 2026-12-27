import { describe, expect, it } from 'vitest';
import { calculatorFor } from '../src/data/grades';
import { calculate, show, type Angle } from '../src/lib/calculator';

const answer = (text: string, angle: Angle = 'deg', previous = 0) => show(calculate(text, angle, previous));

describe('calculator', () => {
  // Every answer here was worked out by hand or from a known exact value.
  it.each([
    ['2+3×4', '14'], ['(2+3)×4', '20'], ['20÷4÷5', '1'], ['10−4−3', '3'], ['0.1+0.2', '0.3'],
    ['-3^2', '−9'], ['(-3)^2', '9'], ['2^3^2', '512'], ['2^-2', '0.25'], ['√(9+16)', '5'], ['√9', '3'], ['2√(16)', '8'],
    ['15%×80', '12'], ['3(4+1)', '15'], ['(1+2)(3+4)', '21'], ['2×-5', '−10'], ['5--2', '7'], ['1÷3', '0.333333333333'],
    ['(-8)^(1÷3)', '−2'], ['1,250+50', '1300'], ['6*7/2', '21'], ['sqrt(49)', '7'], ['(2+3', '5'], ['abs(3−10)', '7'],
    ['999999×999999', '999998000001'], ['10^20', '100000000000000000000'], ['3×10^22', '3×10^22'], ['1÷10^8', '1×10^−8'],
    ['log(1000)', '3'], ['ln(e^5)', '5'], ['.5+.25', '0.75'], ['1÷2+1÷4', '0.75'],
  ])('%s = %s', (text, expected) => expect(answer(text)).toBe(expected));

  it('uses degrees or radians', () => {
    expect(answer('sin(30)')).toBe('0.5');
    expect(answer('cos(90)')).toBe('0');
    expect(answer('tan(45)')).toBe('1');
    expect(answer('sin⁻¹(1)')).toBe('90');
    expect(answer('sin(π)', 'rad')).toBe('0');
    expect(answer('cos(π÷3)', 'rad')).toBe('0.5');
    expect(answer('4tan⁻¹(1)', 'rad')).toBe('3.14159265359');
  });

  it('keeps the last answer whole', () => {
    expect(answer('Ans×3', 'deg', 1 / 3)).toBe('1');
    expect(answer('Ans^2', 'deg', -4)).toBe('16');
  });

  it('reads back the large and small numbers it shows', () => {
    for (const value of [3e22, 1.5e-8, -4.2e30]) expect(calculate(show(value), 'deg')).toBeCloseTo(value, -20);
  });

  it.each([
    ['5÷0', 'divide by 0'], ['0^-1', 'divide by 0'], ['0^0', 'undefined'], ['√(-4)', 'No real'], ['tan(90)', 'Undefined'],
    ['ln(0)', 'positive'], ['cos⁻¹(2)', '−1 to 1'], ['(-4)^(1÷2)', 'negative'], ['10^999', 'Too big'],
    ['2+', 'Finish'], ['2)', 'Finish'], ['', 'Finish'], ['×3', 'Finish'], ['1.2.3.4x', 'Check'], ['alert(1)', 'Check'],
  ])('%s explains the problem', (text, message) => expect(() => calculate(text, 'deg')).toThrow(message));
});

it('is offered from middle school up', () => {
  for (const grade of ['kindergarten', 'grade-3', 'grade-5']) expect(calculatorFor(grade)).toBeUndefined();
  for (const grade of ['grade-6', 'grade-8']) expect(calculatorFor(grade)).toBe('basic');
  for (const grade of ['grade-9', 'grade-12', 'college']) expect(calculatorFor(grade)).toMatch(/^scientific/);
});
