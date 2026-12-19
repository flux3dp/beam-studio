import paper from 'paper';

import { previewParts } from '../../assemblyPreview';
import { defaultForm, parse } from '../../form';
import type { Values } from '../../types';

import { build } from './build';
import { project } from './catalog';

jest.mock('../../../../beambox/PathPreview/AssemblyLab/view', () => ({ createView: jest.fn() }));

beforeAll(() => paper.setup(document.createElement('canvas')));

const defaults = parse(project, defaultForm(project)).values;
const make = (patch: Values) => build({ lines: [], outline: jest.fn(), values: { ...defaults, ...patch } })!;
const path = (pathData: string) => new paper.Path({ insert: false, pathData });

test.each([0, 1, 2, 3, 4, 5, 6, 7])('style %i keeps every fold inside one blank and away from cuts', (style) => {
  for (const window of [0, 1, 2]) {
    for (const sizes of [
      {},
      { depth: 18, height: 12, tab: 4, width: 24 },
      { depth: 280, height: 200, tab: 18, width: 300 },
      { depth: 55.5, height: 48.1, tab: 12.3, width: 32.5 },
    ]) {
      const result = make({ ...sizes, style, window });
      const cuts = result.cut.map(path);
      const folds = result.score!.paths.map(path);
      const bounds = cuts.map((cut) => cut.bounds).reduce((a, b) => a.unite(b));

      expect(bounds.x).toBeCloseTo(0);
      expect(bounds.y).toBeCloseTo(0);
      expect(bounds.width).toBeCloseTo(result.widthMm * 10, 1);
      expect(bounds.height).toBeCloseTo(result.heightMm * 10, 1);
      expect(folds).toHaveLength([12, 8, 12, 12, 24, 6, 16, 12][style]);
      expect(cuts).toHaveLength([1, 5, 5, 6, 2, 7, 10, 2][style] + Number(!!window && style !== 5));
      expect(result.parts).toHaveLength([3, 4, 6].includes(style) ? 2 : 1);
      cuts.forEach((cut, i) => {
        expect(cut.closed).toBe(true);
        expect(cut.getIntersections(cut)).toHaveLength(0);
        expect(cuts.slice(i + 1).some((other) => cut.intersects(other))).toBe(false);
      });
      folds.forEach((fold, i) => {
        expect(fold.closed).toBe(false);
        expect(fold.length).toBeGreaterThan(0);
        expect(cuts.filter((cut) => cut.contains(fold.bounds.center))).toHaveLength(1);
        expect(cuts.some((cut) => cut.intersects(fold))).toBe(false);
        expect(folds.slice(i + 1).some((other) => fold.intersects(other))).toBe(false);
      });
    }
  }
});

test.each([0, 1, 2, 3])('style %i rejects unusable flaps before preview or import', (style) => {
  const form = defaultForm(project);

  Object.assign(form.dimensions, { depth: '50', height: '12', style: String(style), tab: '18' });
  expect(parse(project, form).invalid.has('tab')).toBe(true);
  expect(make({ depth: 50, height: 12, style, tab: 18 })).toBeNull();
  form.dimensions.tab = '4';
  expect(parse(project, form).invalid.size).toBe(0);
});

test('preserves the same fold geometry when changing dash pitch or switching to a solid score', () => {
  const dashed = make({ dash: 1.3, gap: 0.6 });
  const solid = make({ crease: 1 });

  expect(dashed.score?.dash).toEqual([13, 6]);
  expect(solid.score?.dash).toBeUndefined();
  expect(solid.score?.paths).toEqual(dashed.score?.paths);
  expect(solid.cut).toEqual(dashed.cut);
  expect(solid.engrave).toEqual([]);
});

test('drawer allowance changes just the sleeve and the tray slides as one rigid piece', () => {
  const model = make({ style: 3 });
  const wider = make({ allowance: 1, style: 3 });

  expect(wider.cut[0]).toEqual(model.cut[0]);
  expect(wider.widthMm - model.widthMm).toBeCloseTo(4);

  const open = previewParts(model, true);
  const closed = previewParts(model);

  expect(open).toHaveLength(9);
  open.forEach((piece, i) => {
    const dy = piece.kit!.pose.position[1] - closed[i].kit!.pose.position[1];

    expect(dy).toBeCloseTo(i < 5 ? -0.72 * defaults.depth : 0);
    expect(piece.kit!.pose.rotation).toEqual(closed[i].kit!.pose.rotation);
  });
});

test.each(Array.from({ length: 10 }, (_, i) => i + 3))(
  'a %i-sided net leaves a full paper bridge around every eye and an isolated seam per wall',
  (sides) => {
    for (const diameter of [Math.max(24, Math.ceil(16 / Math.sin(Math.PI / sides))), 66, 300]) {
      for (const style of [4, 5]) {
        const height = style === 4 ? 40 : 12;
        const result = make({ diameter, height, sides, stock: 0.8, style });

        expect(result.score!.paths).toHaveLength((style === 4 ? 4 : 1) * sides);
        for (const part of result.parts!) {
          const cuts = part.cuts.map((i) => path(result.cut[i]));
          const outer = cuts.pop()!;

          expect(outer.getIntersections(outer)).toHaveLength(0);
          for (const cut of cuts) {
            expect(outer.contains(cut.bounds.center)).toBe(true);
            expect(outer.intersects(cut)).toBe(false);

            if (style === 5) {
              expect(cut.bounds.width).toBeCloseTo(20);
              expect(outer.getNearestPoint(cut.bounds.center).getDistance(cut.bounds.center)).toBeGreaterThan(19.99);
            }
          }
        }

        const creases = result.score!.paths.map(path);

        for (const [i, fold] of creases.entries()) {
          expect(creases.slice(i + 1).some((other) => other.intersects(fold))).toBe(false);
          expect(result.cut.some((d) => path(d).intersects(fold))).toBe(false);
        }

        if (style === 4) {
          const side = diameter * Math.sin(Math.PI / sides);
          const expected = side + 2 * (0.5 + 2 * 0.8) * Math.tan(Math.PI / sides);

          expect((creases[0].length + 12) / 10).toBeCloseTo(side);
          expect((creases[sides * 2].length + 12) / 10).toBeCloseTo(expected);
          expect(result.parts![1].spread![2]).toBeGreaterThan(height * 0.55);
        } else {
          expect(
            creases.every((fold) => Math.abs(fold.length + 12 - 10 * diameter * Math.sin(Math.PI / sides)) < 0.02),
          ).toBe(true);
        }
      }
    }
  },
);

test.each([0.2, 0.35, 0.8])('locks four corners at their folded positions with %f mm stock', (stock) => {
  for (const tab of [4, 8, 18]) {
    const plan = make({ depth: 40, stock, style: 1, tab, window: 0 });
    const [a, b, c, d, outer] = plan.cut.map(path);
    const { height, width } = a.bounds;

    expect(height / 10).toBeCloseTo(stock + 0.3);
    expect(a.bounds.center.x).toBeCloseTo(140);
    expect(d.bounds.center.x).toBeCloseTo(980);
    expect(a.bounds.center.y + d.bounds.center.y).toBeCloseTo(960);
    expect(b.bounds.center.y + c.bounds.center.y).toBeCloseTo(960);

    // Wrap the first tab around the 90° bend. Compare the measured shoulder, neck and slit.
    const pts = outer.segments.map((s) => s.point).filter((p) => p.x < 280 && p.y < 280);
    const neckAt = 280 - a.bounds.center.y + 280 - 5 * stock;
    const head = pts.filter((p) => p.x < neckAt);
    const offsets = head.map((p) => Math.abs(p.y - 140));

    expect(Math.min(...offsets)).toBeLessThan(width / 2);
    expect(Math.max(...offsets)).toBeGreaterThan(width / 2);
    expect(Math.min(...pts.map((p) => p.x))).toBeCloseTo(280 - 10 * tab);
    expect(plan.parts![0].thickness).toBe(stock);
  }
});

test.each([24, 56, 300])('the lock bottom seats across its receiver and clears both dust flaps at %i mm', (width) => {
  const [slot, outer] = make({ style: 7, width, window: 0 }).cut.map(path);
  const bottom = 10 * (defaults.tab + defaults.depth + defaults.height);
  const x = 10 * (defaults.tab + width * 1.5 + defaults.depth);
  const half = slot.bounds.width / 2;
  const tab = outer.segments.map((s) => s.point).filter((p) => p.y > bottom && Math.abs(p.x - x) < half + 8);

  expect(tab).toHaveLength(8);
  expect(tab.some((p) => Math.abs(p.x - x) > half && p.y > slot.bounds.center.y)).toBe(true);
  expect(tab.some((p) => Math.abs(p.x - x) < half && p.y < slot.bounds.center.y)).toBe(true);

  const dust = outer.segments
    .map((s) => s.point)
    .filter(
      (p) => p.x > (defaults.tab + width) * 10 && p.x < (defaults.tab + width + defaults.depth) * 10 && p.y > bottom,
    );

  expect(dust).toHaveLength(2);
  expect(Math.max(...dust.map((p) => p.y - bottom)) + half + 7).toBeLessThan(5 * width);
});

test('the lid clears opposing arrows on short walls even when both slot centres align', () => {
  const result = make({ allowance: 0.2, height: 12, stock: 0.8, style: 6, tab: 5, window: 0 });
  const [tray, lid] = result.parts!.map((part) => path(result.cut[part.cuts.at(-1)!]).bounds);

  // Both blanks have 12 mm walls, so net width and depth deltas are the fold-line deltas.
  for (const delta of [lid.width - tray.width, lid.height - tray.height]) {
    expect(delta / 20 - 3 * 0.8).toBeCloseTo(0.2);
  }
});
