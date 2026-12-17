import { lockedLinePosition } from './lockedLine';

const line = (x1: number, y1: number, x2: number, y2: number) => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', 'line');

  Object.entries({ x1, x2, y1, y2 }).forEach(([axis, value]) => element.setAttribute(axis, String(value)));

  return element;
};

it('keeps the opposite end anchored and preserves a negative slope', () => {
  const element = line(10, 30, 50, 10);

  expect(lockedLinePosition(element, 'x2', 30)).toEqual({ x2: 30, y2: 20 });
  expect(lockedLinePosition(element, 'y1', 40)).toEqual({ x1: -10, y1: 40 });
});

it('handles changes along horizontal and vertical axes without dividing by zero', () => {
  const horizontal = line(10, 30, 50, 30);
  const vertical = line(10, 30, 10, 60);

  expect(lockedLinePosition(horizontal, 'x2', 30)).toEqual({ x2: 30, y2: 30 });
  expect(lockedLinePosition(horizontal, 'y1', 40)).toEqual({ y1: 30 });
  expect(lockedLinePosition(vertical, 'y1', 40)).toEqual({ x1: 10, y1: 40 });
  expect(lockedLinePosition(vertical, 'x2', 20)).toEqual({ x2: 10 });
});
