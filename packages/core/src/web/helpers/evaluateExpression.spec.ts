import { evaluateExpression, evaluateLengthExpression } from './evaluateExpression';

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

describe('length expressions', () => {
  test.each([
    ['2in', false, 50.8],
    ['2in+3mm', false, 53.8],
    ['2" + 0,3 CM', false, 53.8],
    ['25.4mm', true, 25.4],
    ['1in/2', true, 12.7],
    ['1+3mm', true, 28.4],
    ['2*(1in + 3)', false, 56.8],
    ['(1in + 3mm) * (2 + 1)', true, 85.2],
    ['-(1CM+1) / -2', true, 17.7],
    ['-.5in', false, -12.7],
    ['50+3', false, 53],
    ['1+1/2', true, 38.1],
    ['+1.2e2', false, 120],
    ['1in/3', false, 25.4 / 3],
  ] as const)('evaluates %s (inch display %s) to %d mm', (input, isInch, mm) => {
    expect(evaluateLengthExpression(input, isInch)).toBeCloseTo(mm, 12);
  });

  test.each([
    '5inm',
    '2in mm',
    '2mm²',
    '1cm*2cm',
    '1cm*(2+1in)',
    '1in/1in',
    '2/1in',
    '2in/0',
    '1/(2-2)',
    '1 1/2 in',
    '1/2"',
    '2m',
    '3°',
    "3'",
    '3″',
    '2in +',
    '1..2mm',
    '(1in',
    'alert(1)',
    '1e309',
    '99999999999999999mm',
    '',
    ' '.repeat(2048) + '1',
    '1mm/' + '9'.repeat(400),
    '-('.repeat(60) + '1mm' + ')'.repeat(60),
  ])('rejects %s', (input) => {
    expect(evaluateLengthExpression(input)).toBeNaN();
  });

  test('scalar fields never opt into units implicitly', () => {
    expect(evaluateExpression('2in+3mm')).toBeNaN();
  });
});
