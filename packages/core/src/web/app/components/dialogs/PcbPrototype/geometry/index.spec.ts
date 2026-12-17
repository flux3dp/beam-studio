import type { Copper, Layer, Polygon } from '../types';

import { computeGeometry, containsPoint, intersect, ringWidth, subtract, svgPath } from './index';

const box = (x: number, y: number, width: number, height: number): Polygon => [
  { x, y },
  { x: x + width, y },
  { x: x + width, y: y + height },
  { x, y: y + height },
];
const flash = (...polygons: Polygon[]) => ({ clear: false, polygons });
const layer = (role: Layer['role'], ...primitives: Layer['primitives']): Layer => ({
  holes: [],
  info: '',
  name: role,
  primitives,
  role,
});
const border = box(-1, -2, 24, 16);
const cutout = box(10, 8, 3, 3);
const outline = layer('outline', flash(border, cutout));
const top = layer('top', flash(box(1, 1, 2, 2)), flash(box(4, 1, 2, 2)));
const settings: Copper = { expansion: 0, gap: 0.2, mode: 'clear', zones: [] };
const plan = (edit: Partial<Copper>, face = top) => computeGeometry([outline, face], 'top', { ...settings, ...edit });

describe('PCB copper', () => {
  it('composes in file order, preserving voids inside individual exposures', () => {
    const face = layer(
      'top',
      flash(box(1, 1, 8, 6), box(2, 2, 6, 4)),
      flash(box(0, 2, 4, 2)),
      { clear: true, polygons: [box(1, 2.5, 3, 1)] },
      flash(box(2, 2.75, 1, 0.5)),
    );
    const { copper, issues } = computeGeometry([face, outline, layer('bottom', flash(border))], 'top', settings);

    expect(issues).toEqual([]);
    expect(containsPoint(copper, { x: 1.5, y: 2.25 })).toBe(true);
    expect(containsPoint(copper, { x: 1.5, y: 3 })).toBe(false);
    expect(containsPoint(copper, { x: 2.5, y: 3 })).toBe(true);
    expect(containsPoint(copper, { x: 5, y: 3 })).toBe(false);
  });

  it('clips to the board and accounts for protected copper separately from expansion', () => {
    const { bounds, issues, keep, removal, target } = plan({ zones: [box(11, 4, 1, 2)] });

    expect(bounds).toEqual({ height: 16, width: 24, x: -1, y: -2 });
    expect(issues).toEqual([]);
    for (const point of [
      { x: 11, y: 9 },
      { x: -2, y: 0 },
    ]) {
      expect(containsPoint(keep, point)).toBe(false);
      expect(containsPoint(removal, point)).toBe(false);
    }
    expect(containsPoint(removal, { x: 1, y: 7 })).toBe(true);
    expect(containsPoint(keep, { x: 11.5, y: 5 })).toBe(true);
    expect(containsPoint(target!, { x: 11.5, y: 5 })).toBe(false);
    expect(intersect(keep, removal)).toEqual([]);
    expect(subtract(subtract([border, cutout], keep), removal)).toEqual([]);
  });

  it('isolates around compensated copper and retains the uncut islands', () => {
    const { copper, issues, keep, removal, target } = plan({ expansion: 0.1, mode: 'isolation' });

    expect(issues).toEqual([]);
    expect(containsPoint(copper, { x: 3.05, y: 2 })).toBe(false);
    expect(containsPoint(target!, { x: 3.05, y: 2 })).toBe(true);
    expect(containsPoint(removal, { x: 3.25, y: 2 })).toBe(true);
    expect(containsPoint(keep, { x: 3.31, y: 2 })).toBe(true);
  });

  it.each<Partial<Copper>>([
    { expansion: 0.5 },
    { zones: [box(2, 2, 3, 1)] },
    { zones: [box(3, 2, 0.6, 1), box(3.5, 2, 0.5, 1)] },
    { mode: 'isolation', zones: [box(2, 2, 1.3, 1), box(3.7, 2, 1, 1)] },
  ])('detects new bridges and permits undo for %j', (edit) => {
    expect(plan(edit).bridges).toHaveLength(1);
    expect(plan({ expansion: 0.49 }).bridges).toHaveLength(0);
  });

  it('detects tangent expanded circular pads', () => {
    const pad = (x: number) =>
      flash(
        Array.from({ length: 68 }, (_, i) => ({
          x: x + 0.9 * Math.cos((Math.PI * i) / 34),
          y: 2 + 0.9 * Math.sin((Math.PI * i) / 34),
        })),
      );
    const face = layer('top', pad(2), pad(4));

    expect(plan({ expansion: 0.1 }, face).bridges).toHaveLength(1);
    expect(plan({ expansion: 0.099 }, face).bridges).toHaveLength(0);
  });

  it('distinguishes copper islands inside a pour and detects a connecting zone', () => {
    const face = layer('top', flash(box(0, 0, 9, 7), box(1, 1, 7, 5)), flash(box(3, 2, 2, 2)));

    expect(plan({ expansion: 0.2 }, face).issues).toEqual([]);
    expect(plan({ zones: [box(0.5, 2, 4, 1)] }, face).bridges).toHaveLength(1);
  });

  it('blocks cutout and over-edge violations while clipping the preview', () => {
    const { issues, keep } = plan(
      { expansion: 0.25, zones: [box(11, 7, 1, 2)] },
      layer('top', flash(box(-1, 4, 2, 1))),
    );

    expect(issues).toHaveLength(2);
    expect(containsPoint(keep, { x: -1.1, y: 4.5 })).toBe(false);
    expect(containsPoint(keep, { x: 11.5, y: 8.5 })).toBe(false);
  });

  it('rejects missing, crossed, or ambiguous board contours', () => {
    const [a, b, c, d] = border;

    for (const polygons of [[], [[a, c, d, b]], [border, box(50, 50, 4, 4)], [border, box(22, 0, 2, 2)]]) {
      const result = computeGeometry([top, layer('outline', flash(...polygons))], 'top', settings);

      expect(result.issues).not.toEqual([]);
      expect(result.removal).toEqual([]);
    }
  });

  it('retains CAD coordinates in closed SVG contours', () => {
    expect(svgPath([box(-2, 3, 1, 1)])).toBe('M-2,3L-1,3L-1,4L-2,4Z');
  });
});

describe('annular rings', () => {
  const drill = (x: number) => ({ diameter: 0.8, intent: 'PTH' as const, tool: 'T1', x, y: 0 });

  it('measures the nominal ring at the offset threshold on a sampled circular pad', () => {
    const disc = Array.from({ length: 68 }, (_, i) => ({
      x: 0.9 * Math.cos((Math.PI * i) / 34),
      y: 0.9 * Math.sin((Math.PI * i) / 34),
    }));
    const { copper } = plan({}, layer('top', flash(disc)));

    expect(ringWidth(copper, drill(0.4))).toBe(0.1);
    expect(ringWidth(copper, drill(0.41))).toBe(0.09);
    expect(ringWidth(copper, drill(1.5))).toBe(-1);
  });

  it('accounts for internal clearances and the nearest edge, including tangency', () => {
    const copper = [box(-3, -3, 6, 6), box(-1, -1, 2, 2)];

    expect(ringWidth(copper, drill(0))).toBe(-1.4);
    expect(ringWidth(copper, drill(1.4))).toBe(0);
    expect(ringWidth(copper, drill(1.9))).toBe(0.5);
    expect(ringWidth(copper, drill(2.8))).toBe(-0.2);
  });
});
