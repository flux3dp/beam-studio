import { evaluateExpression } from './evaluateExpression';

describe('test evaluateExpression', () => {
  test.each([
    ['50+10', 60],
    ['2*(3+4)', 14],
    ['-5+2', -3],
    ['10/4', 2.5],
    ['1,5*2', 3],
    ['2+3*4', 14],
    ['10-4-3', 3],
    ['100/10/2', 5],
    [' 12.5 ', 12.5],
    ['.5*4', 2],
    ['-(2+3)', -5],
    ['2*-3', -6],
    ['( 1 + 2 ) * 3', 9],
  ])('%s = %d', (input, expected) => {
    expect(evaluateExpression(input)).toBeCloseTo(expected);
  });

  test.each(['5/0', '5+', 'abc', '2^3', '', '()', '(1+2', '1+2)', '1..2', '12abc', '1e3', '--'])(
    '%s is NaN',
    (input) => {
      expect(evaluateExpression(input)).toBeNaN();
    },
  );

  test('does not throw on deep nesting', () => {
    expect(evaluateExpression(`${'('.repeat(5000)}1${')'.repeat(5000)}`)).toBeNaN();
    expect(evaluateExpression(`${'-'.repeat(5000)}1`)).toBeNaN();
  });
});
