jest.mock('./curText', () => ({ getCurText: jest.fn() }));

import { getTextContent } from './getters';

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
