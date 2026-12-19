import paper from 'paper';

import type { Plan } from '../../types';

import { laminated, laminatedArea } from './laminated';
import { laminatedHeights } from './profiles';

beforeAll(() => paper.setup(document.createElement('canvas')));

const roadStyles = [0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11];

function blanks(style: number, length: number, stock: number) {
  const values = { axle: 5, inset: 24, kerf: 0.4, length, play: 0.8, stock, style, wheel: 38 };
  const parts: NonNullable<Plan['parts']> = [];
  const marks: paper.Path[] = [];
  const bodies: paper.Path[] = [];

  laminated(
    values,
    parts,
    marks,
    (body) => {
      bodies.push(body);

      return [];
    },
    '#aaaaaa',
  );

  return { bodies, marks, parts, values };
}

test.each(roadStyles)('laminated style %i preserves the windscreen opening, seat backs and end contact', (style) => {
  for (const [length, stock] of [
    [92, 6],
    [110, 3],
    [160, 2],
  ]) {
    const { bodies, marks, parts, values } = blanks(style, length, stock);
    const scale = length / 110;
    const height = laminatedHeights[style] * scale;
    const area = bodies.reduce((sum, p) => sum + p.bounds.area, 0);

    expect(laminatedArea(values)).toBe(Math.ceil(area / 100 - 1e-7));
    for (const [i, body] of bodies.slice(0, 6).entries()) {
      const { bottom, left, right } = body.bounds;

      expect(body.getIntersections(body)).toHaveLength(0);
      // A broad band of every ply meets each glued-on endplate.
      for (const x of [left + 0.01, right - 0.01]) {
        for (const y of [7, 12]) expect(body.contains(new paper.Point(x, bottom - y * scale))).toBe(true);
      }

      if (i === 0 || i === 5) continue;

      const seat = [44, 50, 68, 53, 51, 73, 0, 70, 55, 84, 85, 46][style];
      const sightline = [7, 8, 23, 15, 12, 18, 0, 9, 17, 17, 15, 7][style];
      // The far sign ply is cut face up and turned over in assembly.
      const mirrored = parts[i].rotation[1] !== 0;
      const point = (x: number, y: number) =>
        new paper.Point(mirrored ? right - x * scale : left + x * scale, bottom - height + y * scale);
      const line = new paper.Path.Line({ from: point(seat, sightline), insert: false, to: point(111, sightline) });

      expect(body.intersects(line)).toBe(false);
      expect(body.contains(point(seat + 2, laminatedHeights[style] - 20))).toBe(true);

      if (style === 1) expect(body.contains(point(18, 24))).toBe(false);
    }
    for (const [i, panel] of bodies.entries()) {
      if (i < 6) continue;

      const face = parts[i];
      const art = marks.filter((mark) => panel.contains(mark.firstSegment.point));

      expect(Math.abs(face.position[0]) - stock / 2).toBeCloseTo(length / 2);

      const overhang = i === 7 && [0, 1, 7, 8].includes(style) ? Math.min(stock + 1, 4.5) : 0;

      expect(panel.bounds.width).toBeCloseTo(6 * stock + 2 * overhang);
      expect(art.length).toBeGreaterThanOrEqual(4);
      for (const stroke of art) expect(stroke.intersects(panel)).toBe(false);
    }
  }
});

test.each(roadStyles)('the cut face of style %i keeps its lamps and grille on solid material', (style) => {
  for (const length of [92, 110, 160]) {
    for (const stock of [2, 3, 6]) {
      const { bodies, marks } = blanks(style, length, stock);
      const front = bodies.at(-1)!;
      const features = marks.filter((mark) => front.bounds.contains(mark.bounds.center));

      expect(front.getIntersections(front)).toHaveLength(0);
      expect(features.length).toBeGreaterThanOrEqual(4);
      for (const [i, mark] of features.entries()) {
        expect(front.contains(mark.firstSegment.point)).toBe(true);
        expect(mark.intersects(front)).toBe(false);
        expect(
          features
            .slice(i + 1)
            .filter((other) => other.intersects(mark))
            .map((other) => [mark.pathData, other.pathData]),
        ).toEqual([]);
      }
    }
  }
});

test.each([
  [3, 8, 5],
  [4, 5, 2],
])('style %i raises only the centre plies and marks both exposed faces', (style, rise, count) => {
  const { bodies, marks, parts } = blanks(style, 110, 3);
  const h = laminatedHeights[style];

  for (const [index, body] of bodies.slice(0, 6).entries()) {
    const middle = index === 2 || index === 3;

    expect(body.bounds.height).toBeCloseTo(h - (middle ? 0 : rise));

    if (!middle) continue;

    const artwork = marks.filter((mark) => body.contains(mark.firstSegment.point));

    expect(artwork).toHaveLength(count);
    for (const mark of artwork) {
      expect(mark.bounds.bottom).toBeLessThan(body.bounds.top + rise);
      expect(mark.intersects(body)).toBe(false);
    }
    expect(parts[index].rotation).toEqual(parts[index === 2 ? 0 : 5].rotation);
  }
});
