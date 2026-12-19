jest.mock('./curText', () => ({ getCurText: jest.fn() }));

import { getFontSize, getLetterSpacing, getTextContent } from './getters';

it('retains leading and trailing blank lines while merging wrapped spans', () => {
  const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');

  text.innerHTML = '<tspan/><tspan/><tspan>LI</tspan><tspan data-wrapped="1">NE</tspan><tspan/>';
  expect(getTextContent(text)).toBe('\n\nLINE\n');
});

it('returns direct SVG wording without including metadata', () => {
  const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');

  text.innerHTML = '<title>label</title>Single direct line';
  expect(getTextContent(text)).toBe('Single direct line');
});

it.each([
  ['150pt', 200],
  ['12pc', 192],
  ['25.4mm', 96],
  ['2.54cm', 96],
  ['1in', 96],
  ['101.6Q', 96],
  ['200px', 200],
  ['200', 200],
] as const)('converts font size %s into SVG units', (size, expected) => {
  const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');

  text.setAttribute('font-size', size);
  expect(getFontSize(text)).toBeCloseTo(expected);
});

it('normalizes absolute letter spacing to the font size without scaling em values', () => {
  const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');

  text.setAttribute('font-size', '150pt');
  for (const spacing of ['40', '40px', '30pt', '0.2em']) {
    text.setAttribute('letter-spacing', spacing);
    expect(getLetterSpacing(text)).toBeCloseTo(0.2);
  }

  text.setAttribute('letter-spacing', 'normal');
  expect(getLetterSpacing(text)).toBe(0);
});
