import type { IPoint } from '@core/interfaces/ISVGCanvas';

import { curvedStock } from './curvedStock';

const samples = (ring: IPoint[]) =>
  ring.flatMap((a, i) => {
    const b = ring[(i + 1) % ring.length];

    return [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }];
  });

test('rounded rectangles remain inside the true corner arcs, including a zero length side', () => {
  const [ring] = curvedStock(
    'M10 0h80a10 10 0 0 1 10 10v0a10 10 0 0 1 -10 10h-80a10 10 0 0 1 -10 -10v0a10 10 0 0 1 10 -10Z',
  );

  expect(ring.length).toBeGreaterThan(16);
  for (const { x, y } of samples(ring)) {
    expect(Math.hypot(x - Math.min(90, Math.max(10, x)), y - 10)).toBeLessThan(10);
  }
});

test('keeps a rotated elliptical hole clear, regardless of winding or order', () => {
  const [outer, hole] = curvedStock('M0 -30A30 10 90 1 0 0 30A30 10 90 1 0 0 -30ZM-50 -50v100h100v-100Z');

  expect(outer.length).toBe(4);
  expect(hole.length).toBeGreaterThan(20);
  for (const { x, y } of samples(hole)) expect(Math.hypot(x / 10, y / 30)).toBeGreaterThan(1);
});

test('handles relative smooth curves without changing material sides', () => {
  const [ring] = curvedStock('M0 0q10 10 20 0t20 0c5 10 15 10 20 0s15 -10 20 0v30h-80Z');

  expect(ring.length).toBeGreaterThan(40);
  expect(Math.min(...ring.map(({ y }) => y))).toBeGreaterThan(-7.5);
});

test.each(['M0 0Q60 90 120 0V120H0Z', 'M0 0C40 60 80 60 120 0V120H0Z'])(
  'a concave Bézier stays on the material side along the entire chord %s',
  (d) => {
    const [ring] = curvedStock(d);

    expect(ring.length).toBeGreaterThan(16);
    for (const { x, y } of samples(ring)) {
      const t = x / 120;

      expect(y).toBeGreaterThan(180 * t * (1 - t));
    }
  },
);

test.each([
  'M0 0Q5 1 10 0L0 10',
  'M0 0C2 2 8 8 10 10L0 10 10 0Z',
  'M0 0H10V10H0ZM4 2Q5 3 6 2V6H4ZM4.5 4h1v1h-1Z',
  'M0 0H10V10H0ZM4 2Q5 3 6 2V6H4ZM5 4h3v3h-3Z',
  'M0 0H10V10H0ZM11 2Q12 3 13 2V6H11Z',
  'M0 0Q5 .01 10 0V.04H0Z',
  'M10 0a10 10 0 1 1 -20 0a10 10 0 1 1 20 0ZM9.99 0a9.99 9.99 0 1 1 -19.98 0a9.99 9.99 0 1 1 19.98 0Z',
  'M0 0A900000 900000 0 1 0 1 1Z',
  'M0 0C0 1e999 100 100 20 0Z',
])('rejects open, intersecting, disconnected, collapsed or excessive geometry %s', (d) => {
  expect(() => curvedStock(d)).toThrow();
});
