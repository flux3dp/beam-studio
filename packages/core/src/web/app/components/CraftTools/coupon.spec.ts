import { SVGPathData } from 'svg-pathdata';

import { clipArtwork, coupons, stops } from './coupon';
import type { Source } from './scene';

const path = (d: string, fill = false) =>
  ({ ...bounds(d), d, element: document.createElementNS('http://www.w3.org/2000/svg', 'path'), fill }) as Source;

function bounds(d: string) {
  const { maxX, maxY, minX, minY } = new SVGPathData(d).getBounds();

  return { height: maxY - minY, width: maxX - minX, x: minX, y: minY };
}

const crop = { height: 20, width: 20, x: 10, y: 10 };

it('clips open strokes with no invented cut across the border', () => {
  const { parts } = clipArtwork([path('M0 20H40')], crop);

  expect(parts).toHaveLength(1);
  expect(parts[0].d).not.toMatch(/z/i);
  expect(bounds(parts[0].d)).toEqual({ height: 0, width: 20, x: 0, y: 10 });
});
it('limits filled samples to their intersection and preserves the local feature size', () => {
  const { parts } = clipArtwork([path('M8 12H18V24H8Z', true)], crop);

  expect(bounds(parts[0].d)).toEqual({ height: 12, width: 8, x: 0, y: 2 });

  const row = coupons(stops(3, 15, 2), parts, crop);

  expect(row.cells.map((c) => c.value)).toEqual([13, 15, 17]);
  expect(bounds(row.cells[2].parts[0].d)).toEqual({ height: 12, width: 8, x: 50, y: 4 });
});
it('refuses to silently crop live text', () => {
  const text = { ...path('M8 12H18V24H8Z'), textMatrix: {} as DOMMatrix };

  expect(clipArtwork([text], crop)).toEqual({ partialText: true, parts: [] });
});
it('keeps gauge thickness independent from the measured slot width', () => {
  const { cells, edges } = coupons(stops(3, 4, 0.1), [], crop, {
    length: 12,
    onPick: jest.fn(),
    slot: 4,
    thickness: 4,
  });

  expect(cells.map((c) => c.value)).toEqual([3.9, 4, 4.1]);
  expect(bounds(cells[2].parts[0].d).height).toBeCloseTo(4.1);
  expect(bounds(edges[1].d).height).toBeCloseTo(14);
});
