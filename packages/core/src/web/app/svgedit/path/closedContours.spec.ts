import { hasClosedContours } from './closedContours';

it.each([
  'M500 700 H900 V800 H500 V700',
  'm1 2 v10 h30 v-10 h-30',
  'M1 1 L2 2 L1 1 M8 5 H6 V3 Z',
  'M1 1 L2 2 Z m10 4 a5 5 0 1 1 -10 0 a5 5 0 1 1 10 0',
])('accepts explicit and geometric closure of each subpath in %s', (d) => {
  expect(hasClosedContours(d)).toBe(true);
});

it.each(['', 'M1 1', 'M1 1 H6 V9 M6 9 V3 H9 Z', 'M1 1 H6 V9 Z l1 0', 'M0 0 L2'])(
  'rejects incomplete or open contours in %s',
  (d) => {
    expect(hasClosedContours(d)).toBe(false);
  },
);
