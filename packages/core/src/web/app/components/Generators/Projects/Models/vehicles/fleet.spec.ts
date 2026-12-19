import paper from 'paper';
import { Quaternion, Vector3 } from 'three';

import { defaultForm, parse } from '../../form';
import type { Plan, Values } from '../../types';

import { build } from './build';
import { project } from './catalog';

const defaults = parse(project, defaultForm(project)).values;
const create = (patch: Values) => build({ lines: [], outline: jest.fn(), values: { ...defaults, ...patch } })!;
const path = (pathData: string) => new paper.Path({ insert: false, pathData });
const skins = (kit: Plan) =>
  kit.parts!.filter(({ name }) => name.startsWith('Body')).sort((a, b) => a.position[1] - b.position[1]);

beforeAll(() => paper.setup(document.createElement('canvas')));
beforeEach(() => jest.clearAllMocks());

test('validates only active controls and preserves the calibrated draft across switches', () => {
  const draft = defaultForm(project);
  const select = (style: number, construction: number) => {
    Object.assign(draft.dimensions, { construction: String(construction), style: String(style) });

    return parse(project, draft);
  };

  Object.assign(draft.dimensions, { boom: '', bucket: '90', fit: '0.15', passenger: '2', stock: '3,1', width: '53' });
  expect(select(6, 0).invalid).toEqual(new Set(['boom', 'bucket']));
  expect(select(7, 0).invalid).toEqual(new Set(['passenger']));
  expect(select(8, 1).invalid.size).toBe(0);
  expect(select(8, 1).values).toMatchObject({ fit: defaults.fit, stock: 3.1, width: defaults.width });
  draft.dimensions.passenger = '1';
  expect(select(7, 0).values).toMatchObject({ fit: 0.15, passenger: 1, stock: 3.1, width: 53 });
  draft.dimensions.fit = '0.13';
  draft.dimensions.width = '65';
  expect(select(7, 1).invalid.size).toBe(0);
  expect(select(7, 0).invalid).toEqual(new Set(['fit', 'width']));
});

describe.each([0, 1])('Fleet construction %i', (construction) => {
  test.each([4, 5, 7, 8, 9, 10, 11])(
    'style %i reports the entire sheet and keeps outside skins facing out',
    (style) => {
      const kit = create({ construction, style });
      const sides = skins(kit);
      const cuts = kit.cut.map(path);
      const shellExtras: Record<number, number> = { 4: 2, 5: 3, 7: 1, 8: 3, 9: 4, 10: 1, 11: 2 };
      const additional = construction ? 0 : (shellExtras[style] ?? 0);

      expect(kit.parts).toHaveLength(14 + additional);
      expect(kit.widthMm).toBeLessThanOrEqual(300);
      expect(kit.heightMm).toBeLessThanOrEqual(210);
      expect(Math.max(...cuts.map((p) => p.bounds.right)) / 10).toBeCloseTo(kit.widthMm);
      expect(Math.max(...cuts.map((p) => p.bounds.bottom)) / 10).toBeCloseTo(kit.heightMm);
      expect(sides).toHaveLength(construction ? 6 : 2);

      const [near, far] = [sides[0], sides.at(-1)!];
      const left = cuts[near.cuts.at(-1)!];
      const right = cuts[far.cuts.at(-1)!];

      for (const face of [near, far]) {
        const normal = new Vector3(0, 0, 1).applyQuaternion(new Quaternion(...face.rotation));

        expect(normal.y).toBeCloseTo(Math.sign(face.position[1]));
      }
      expect(near.position[1]).toBeCloseTo(-far.position[1]);
      expect(near.position[2]).toBeCloseTo(far.position[2]);
      right.scale(-1, 1, right.bounds.center);
      right.position = left.position;
      for (const { point } of left.segments) {
        expect(right.getNearestPoint(point).getDistance(point)).toBeLessThan(0.001);
      }
    },
  );

  test('both exterior faces display a right-reading rally number', () => {
    const kit = create({ construction, style: 11 });
    const sides = skins(kit);
    const marks = kit.engrave.map(path);

    for (const side of [sides[0], sides.at(-1)!]) {
      const box = path(kit.cut[side.cuts.at(-1)!]).bounds;
      const number = marks.filter(
        ({ bounds }) =>
          box.contains(bounds) &&
          Math.abs(bounds.center.x - box.center.x) < 10 &&
          bounds.height > 35 &&
          bounds.width > 25,
      );

      expect(number).toHaveLength(1);

      // Read the diagonal below the horizontal bar. On a 7 it runs
      // downwards to the left as seen from either exposed sheet face.
      const [seven] = number;
      const { bounds } = seven;
      const strokeCenter = (fraction: number) => {
        const y = bounds.top + fraction * bounds.height;
        const line = new paper.Path.Line({ from: [bounds.left - 1, y], insert: false, to: [bounds.right + 1, y] });
        const hits = seven.getIntersections(line);

        expect(hits).toHaveLength(2);

        return (hits[0].point.x + hits[1].point.x) / 2;
      };

      expect(strokeCenter(0.8)).toBeLessThan(strokeCenter(0.4));
    }
  });

  test.each([
    { inset: 22, length: 110, wheel: 30 },
    { inset: 24, length: 92, wheel: 38 },
  ])('patrol lettering reads in the same direction and clears both wheels at %o', ({ inset, length, wheel }) => {
    const kit = create({ construction, inset, length, style: 4, wheel });
    const sides = skins(kit);
    const marks = kit.engrave.map(path);
    // An asymmetric stencil has the same outline in sheet coordinates on each
    // decorated face. A blanket reflection of the far skin reverses the glyphs.
    const letters = [sides[0], sides.at(-1)!].map((side) => {
      const box = path(kit.cut[side.cuts.at(-1)!]).bounds;

      return marks
        .filter(({ bounds }) => box.contains(bounds) && Math.abs(bounds.center.x - box.center.x) < 180)
        .filter(({ segments }) => segments.length >= 10)
        .sort((a, b) => a.position.x - b.position.x)
        .map((stroke) => {
          for (const offset of [inset, length - inset]) {
            const axle = new paper.Point(box.left + offset * 10, box.bottom - 75);

            expect(stroke.getNearestPoint(axle).getDistance(axle)).toBeGreaterThan(wheel * 5);
          }
          stroke.position = new paper.Point(0, 0);

          return stroke.segments.map(({ point }) => [Math.round(point.x * 100) || 0, Math.round(point.y * 100) || 0]);
        });
    });

    expect(letters[0].length).toBeGreaterThanOrEqual(4);
    expect(letters[0]).toEqual(letters[1]);
  });

  test.each([
    { axle: 5, fit: 0.25, inset: 24, kerf: 0.4, length: 92, play: 0.8, stock: 6, wheel: 24, width: 34 },
    { axle: 3.7, fit: 0.15, inset: 21, kerf: 0.25, length: 113, play: 0.45, stock: 3.3, wheel: 33, width: 49 },
    { axle: 2, fit: 0, inset: 18, kerf: 0, length: 160, play: 0.2, stock: 2, wheel: 38, width: 64 },
  ])('glazes every passenger van ply without changing the running gear at %o', (patch) => {
    const values = { ...patch, construction, style: 7 };
    const cargo = create({ ...values, passenger: 0 });
    const kit = create({ ...values, passenger: 1 });
    const cuts = kit.cut.map(path);
    const { axle, inset, kerf, length, play, stock, wheel, width } = patch;
    const halfWidth = construction ? 3 * stock : width / 2;
    const wheels = kit.parts!.filter(({ name }) => name.startsWith('Wheel'));

    expect(wheels).toHaveLength(4);
    expect(kit.engrave).not.toEqual(cargo.engrave);

    if (length === 160) expect(kit.widthMm).toBeGreaterThan(300);

    const marks = kit.engrave.map(path);
    const plainSides = skins(cargo);

    for (const [i, side] of skins(kit).entries()) {
      const plain = plainSides[i];
      const outer = cuts[side.cuts.at(-1)!];
      const holes = side.cuts.slice(0, -1).map((idx) => cuts[idx]);

      expect(side.cuts.length).toBeGreaterThan(plain.cuts.length);
      expect(outer.pathData).toBe(path(cargo.cut[plain.cuts.at(-1)!]).pathData);
      for (const [j, hole] of holes.entries()) {
        expect(outer.contains(hole.bounds.center)).toBe(true);
        expect([outer, ...holes.slice(j + 1)].some((other) => other.intersects(hole))).toBe(false);
      }

      const decoration = marks.filter((m) => outer.bounds.contains(m.bounds.center));

      if (i === 0 || i === plainSides.length - 1) expect(decoration.length).toBeGreaterThan(0);
      else expect(decoration).toHaveLength(0);

      for (const mark of decoration) {
        expect(outer.contains(mark.firstSegment.point)).toBe(true);
        expect([outer, ...holes].some((other) => other.intersects(mark))).toBe(false);
        expect(holes.some((hole) => hole.contains(mark.firstSegment.point))).toBe(false);
      }
      for (const bore of holes.slice(-2)) {
        expect(bore.bounds.width / 10 + kerf).toBeCloseTo(axle + play);
        expect(Math.abs(bore.position.x - outer.position.x) / 10).toBeCloseTo(length / 2 - inset);

        // Subtract the maximum bearing drop and the radius lost to cutting the tire.
        const sill = (outer.bounds.bottom - bore.position.y) / 10;

        expect((wheel - kerf - play) / 2 - sill).toBeGreaterThan(3);
      }
    }

    for (const {
      cuts: [hole, tire],
      position: [x, y, z],
    } of wheels) {
      expect(cuts[hole].bounds.width / 10 + kerf).toBeCloseTo(axle);
      expect(cuts[tire].bounds.width / 10).toBeCloseTo(wheel);
      expect(z).toBeCloseTo(wheel / 2);
      expect(Math.abs(x)).toBeCloseTo(length / 2 - inset);
      expect(Math.abs(y) - stock * 1.5 - halfWidth).toBeCloseTo(0.5);
    }
  });
});

test.each([
  { length: 98, stock: 5.7, style: 4 },
  { fit: 0.15, length: 94, stock: 3.4, style: 5 },
  { length: 139, stock: 5.5, style: 11 },
])('shell engraving clears the edge and tab openings at %o', (patch) => {
  const kit = create({ ...patch, construction: 0 });
  const cuts = kit.cut.map(path);

  for (const mark of kit.engrave.map(path)) {
    expect(cuts.filter((cut) => cut.intersects(mark)).map((cut) => cut.pathData)).toEqual([]);
    expect(cuts.filter((cut) => cut.contains(mark.firstSegment.point))).toHaveLength(1);
  }
});
