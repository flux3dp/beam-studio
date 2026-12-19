import paper from 'paper';

import type { CoasterValues } from '../types';

import { buildCoasterGeometry } from './buildCoaster';

const boundsOf = (pathData: string) => new paper.CompoundPath({ insert: false, pathData }).bounds;
const areaOf = (pathData: string) => Math.abs(new paper.CompoundPath({ insert: false, pathData }).area);

// lettering outlined y-down: 1000 wide, 700 tall above the baseline
const TEXT = 'M0,-700L1000,-700L1000,0L0,0Z';

const values = (patch: Partial<CoasterValues> = {}): CoasterValues => ({
  font: null,
  motif: 'leaf',
  shape: 'circle',
  sizeMm: 90,
  text: '',
  ...patch,
});

const build = (patch: Partial<CoasterValues> = {}, text: null | string = null) => {
  const result = buildCoasterGeometry(values(patch), text);

  if (result.ok === false) throw new Error(JSON.stringify(result.issues));

  return result.build;
};

describe('buildCoasterGeometry', () => {
  // the specs measure the results with paper too
  beforeAll(() => paper.setup(document.createElement('canvas')));

  test('builds in its own paper project and gives the active one back', () => {
    const active = paper.project;

    build();

    expect(paper.project).toBe(active);
    expect(active.activeLayer.children).toHaveLength(0);
  });

  test.each(['circle', 'rounded-square', 'scallop', 'octagon', 'hexagon', 'shield'] as const)(
    'keeps the %s cut at full size with inset engraved bands and library art',
    (shape) => {
      const result = buildCoasterGeometry(
        values({ frame: 'double', leftIcon: 'mark', motif: 'none', shape, sizeMm: 40 }),
        null,
        { mark: 'M0 0H100V100H0Z' },
      );

      if (!result.ok) throw new Error('Expected fitted art');

      const { cut, engrave } = result.build;

      expect(cut).toHaveLength(1);
      expect(boundsOf(cut[0]).width).toBeCloseTo(400, 1);
      expect(boundsOf(cut[0]).height).toBeCloseTo(400, 1);
      expect(engrave).toHaveLength(3);
      for (const band of engrave.slice(1)) {
        const ring = new paper.CompoundPath({ insert: false, pathData: band });

        expect(ring.contains(new paper.Point(200, 200))).toBe(false);
        expect(ring.intersects(new paper.CompoundPath({ insert: false, pathData: engrave[0] }))).toBe(false);
        expect(ring.bounds.left).toBeGreaterThan(10);
      }
    },
  );

  test('will not silently drop an unavailable library element', () => {
    expect(() => build({ leftIcon: 'absent', motif: 'none' })).toThrow('Missing coaster artwork');
  });

  test('default: one 90 mm circle to cut and one leaf centred in the middle 60%', () => {
    const { cut, engrave, heightMm, widthMm } = build();

    expect([widthMm, heightMm]).toEqual([90, 90]);
    expect(cut).toHaveLength(1);

    const outline = boundsOf(cut[0]);

    expect(outline.x).toBeCloseTo(0);
    expect(outline.y).toBeCloseTo(0);
    expect(outline.width).toBeCloseTo(900);
    expect(outline.height).toBeCloseTo(900);
    // a circle, not a square: π r²
    expect(areaOf(cut[0])).toBeCloseTo(Math.PI * 450 * 450, -3);

    expect(engrave).toHaveLength(1);

    const leaf = boundsOf(engrave[0]);

    expect(leaf.center.x).toBeCloseTo(450);
    expect(leaf.center.y).toBeCloseTo(450);
    // fitted to the 54 mm square: touches two of its sides, crosses none
    expect(Math.max(leaf.width, leaf.height)).toBeCloseTo(540);
    expect(leaf.left).toBeGreaterThanOrEqual(180 - 1e-3);
    expect(leaf.right).toBeLessThanOrEqual(720 + 1e-3);
  });

  test.each(['coffee', 'flower', 'heart'] as const)('fits the %s motif above lettering at minimum size', (motif) => {
    const { cut, engrave } = build({ motif, sizeMm: 40 }, TEXT);
    const icon = new paper.CompoundPath({ insert: false, pathData: engrave[0] });

    expect(cut).toHaveLength(1);
    expect(icon.children.every((item) => (item as paper.Path).closed)).toBe(true);
    expect(icon.bounds.center.x).toBeCloseTo(200);
    expect(icon.bounds.bottom).toBeLessThan(boundsOf(engrave[1]).top);
    expect(icon.bounds.width).toBeLessThanOrEqual(240.001);
    expect(Math.abs(icon.area)).toBeGreaterThan(0);
  });

  test('rounded square, 80 mm, no motif, no text: only the outline, with 4 mm corners', () => {
    const { cut, engrave } = build({ motif: 'none', shape: 'rounded-square', sizeMm: 80 });

    expect(engrave).toEqual([]);
    expect(cut).toHaveLength(1);

    const outline = boundsOf(cut[0]);

    expect(outline.width).toBeCloseTo(800);
    expect(outline.height).toBeCloseTo(800);
    // the four corners cut off (4 - π) r² each, r = 40
    expect(areaOf(cut[0])).toBeCloseTo(800 * 800 - (4 - Math.PI) * 40 * 40, -1);
  });

  test('leaf and text: the leaf in the top 60% of the square, the text in the bottom 30%, apart', () => {
    const { engrave } = build({ motif: 'leaf', sizeMm: 80 }, TEXT);
    // square: 48 mm side from (16, 16) mm
    const leaf = boundsOf(engrave[0]);
    const text = boundsOf(engrave[1]);

    expect(engrave).toHaveLength(2);
    expect(leaf.top).toBeGreaterThanOrEqual(160 - 1e-3);
    expect(leaf.bottom).toBeLessThanOrEqual(160 + 288 + 1e-3);
    expect(text.top).toBeGreaterThanOrEqual(160 + 336 - 1e-3);
    expect(text.bottom).toBeLessThanOrEqual(640 + 1e-3);
    expect(text.top).toBeGreaterThan(leaf.bottom);
    // 14.4 mm box, but lettering stops at 12 mm; shape kept
    expect(text.height).toBeCloseTo(120);
    expect(text.width / text.height).toBeCloseTo(1000 / 700);
    expect(text.center.x).toBeCloseTo(400);
  });

  test('text only: centred in the square, at most 12 mm tall', () => {
    const { engrave } = build({ motif: 'none' }, TEXT);
    const text = boundsOf(engrave[0]);

    expect(engrave).toHaveLength(1);
    expect(text.center.x).toBeCloseTo(450);
    expect(text.center.y).toBeCloseTo(450);
    expect(text.height).toBeCloseTo(120);
  });

  test('a long text shrinks uniformly to the width of the square', () => {
    const { engrave } = build({ motif: 'none', sizeMm: 90 }, 'M0,-700L10000,-700L10000,0L0,0Z');
    const text = boundsOf(engrave[0]);

    expect(text.width).toBeCloseTo(540);
    expect(text.height).toBeCloseTo(540 * 0.07);
  });

  test('text that would be under 3 mm tall is a fit error on the text field', () => {
    const result = buildCoasterGeometry(values({ sizeMm: 40 }), 'M0,-700L100000,-700L100000,0L0,0Z');

    expect(result).toEqual({ issues: { text: { code: 'too_small' } }, ok: false });
  });

  test('text without ink is a fit error too', () => {
    expect(buildCoasterGeometry(values(), '')).toEqual({ issues: { text: { code: 'too_small' } }, ok: false });
  });

  test.each([40, 150])('builds the %i mm limits', (sizeMm) => {
    const { cut } = build({ shape: 'rounded-square', sizeMm });

    expect(boundsOf(cut[0]).width).toBeCloseTo(sizeMm * 10);
  });
});
