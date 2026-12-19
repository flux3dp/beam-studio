import paper from 'paper';

import type { NameplateValues } from '../types';

import { buildNameplateGeometry } from './buildNameplate';

const boundsOf = (pathData: string) => new paper.CompoundPath({ insert: false, pathData }).bounds;

const TEXT = 'M0,-700L3000,-700L3000,0L0,0Z';

const values = (patch: Partial<NameplateValues> = {}): NameplateValues => ({
  font: null,
  heightMm: 40,
  holes: 'pair',
  text: 'Studio 12',
  widthMm: 120,
  ...patch,
});

const build = (patch: Partial<NameplateValues> = {}, text = TEXT) => {
  const result = buildNameplateGeometry(values(patch), text);

  if (result.ok === false) throw new Error(JSON.stringify(result.issues));

  return result.build;
};

describe('buildNameplateGeometry', () => {
  // the specs measure the results with paper too
  beforeAll(() => paper.setup(document.createElement('canvas')));

  test.each(['line', 'bead', 'double', 'sprig'] as const)(
    'keeps mirrored icons and %s trim clear of text and holes',
    (frame) => {
      const result = buildNameplateGeometry(
        values({ frame, leftIcon: 'flag', mirror: true, rightIcon: 'flag' }),
        TEXT,
        { flag: 'M0 0 L100 50 L0 100 Z' },
      );

      if (!result.ok) throw new Error('Expected fitted name');

      const { cut, engrave } = result.build;
      const [a, b] = cut.map(boundsOf);
      const [label, left, right] = engrave.map(boundsOf);

      expect(left.left).toBeGreaterThan(a.right);
      expect(left.right).toBeLessThan(label.left);
      expect(right.left).toBeGreaterThan(label.right);
      expect(right.right).toBeLessThan(b.left);

      const tip = (d: string) => new paper.CompoundPath({ insert: false, pathData: d }).children[0] as paper.Path;

      expect(tip(engrave[1]).segments[1].point.x).toBeCloseTo(left.right);
      expect(tip(engrave[2]).segments[1].point.x).toBeCloseTo(right.left);
      for (const trim of engrave.slice(3)) {
        const path = new paper.CompoundPath({ insert: false, pathData: trim });

        for (const d of [...cut.slice(0, 2), ...engrave.slice(0, 3)]) {
          expect(path.intersects(new paper.CompoundPath({ insert: false, pathData: d }))).toBe(false);
        }
      }
    },
  );

  test('reduces icons as names grow so the name remains dominant', () => {
    const result = buildNameplateGeometry(
      values({ frame: 'sprig', leftIcon: 'flag', rightIcon: 'flag' }),
      'M0 0H800V100H0Z',
      { flag: 'M0 0 L100 50 L0 100 Z' },
    );

    if (!result.ok) throw new Error('Expected fitted long name');

    const [text, left, right] = result.build.engrave.map(boundsOf);

    expect(left.height).toBeCloseTo(text.height * 0.82, 2);
    expect(right.height).toBeCloseTo(text.height * 0.82, 2);
  });

  test('rejects cramped names instead of overlapping the decoration', () => {
    const result = buildNameplateGeometry(
      values({ frame: 'double', heightMm: 20, leftIcon: 'flag', rightIcon: 'flag', widthMm: 60 }),
      'M0 0H6000V120H0Z',
      { flag: 'M0 0 L100 50 L0 100 Z' },
    );

    expect(result).toMatchObject({ issues: { text: { code: 'too_small' } }, ok: false });
  });

  test('120 × 40 mm with two holes: 4 mm holes 6 mm from each end on the centreline, cut before the plate', () => {
    const { cut, engrave, heightMm, widthMm } = build();

    expect([widthMm, heightMm]).toEqual([120, 40]);
    expect(cut).toHaveLength(3);

    const [left, right, plate] = cut.map(boundsOf);

    expect(left.center.x).toBeCloseTo(60);
    expect(left.center.y).toBeCloseTo(200);
    expect(left.width).toBeCloseTo(40);
    expect(left.height).toBeCloseTo(40);
    expect(right.center.x).toBeCloseTo(1140);
    expect(right.center.y).toBeCloseTo(200);
    expect(right.width).toBeCloseTo(40);
    expect(plate.width).toBeCloseTo(1200);
    expect(plate.height).toBeCloseTo(400);

    const text = boundsOf(engrave[0]);

    // the text box is inset 12 mm left and right, so the lettering clears both holes
    expect(text.left).toBeGreaterThanOrEqual(120 - 1e-3);
    expect(text.right).toBeLessThanOrEqual(1080 + 1e-3);
    expect(text.left).toBeGreaterThan(left.right);
    expect(text.right).toBeLessThan(right.left);
    expect(text.center.x).toBeCloseTo(600);
    expect(text.center.y).toBeCloseTo(200);
  });

  test('no holes: only the plate is cut and the text box is inset 4 mm', () => {
    const { cut, engrave } = build({ holes: 'none' }, 'M0,-700L10000,-700L10000,0L0,0Z');

    expect(cut).toHaveLength(1);
    expect(boundsOf(engrave[0]).width).toBeCloseTo(1200 - 80);
  });

  test('a short name stops at 60% of the plate height', () => {
    const { engrave } = build({ holes: 'none' }, 'M0,-700L700,-700L700,0L0,0Z');
    const text = boundsOf(engrave[0]);

    expect(text.height).toBeCloseTo(240);
    expect(text.width).toBeCloseTo(240);
  });

  test('a long name fits the width by uniform scaling', () => {
    const { engrave } = build({}, 'M0,-700L9600,-700L9600,0L0,0Z');
    const text = boundsOf(engrave[0]);

    expect(text.width).toBeCloseTo(960);
    expect(text.height).toBeCloseTo(70);
  });

  test('a name that cannot reach 3 mm is a fit error on the name field', () => {
    expect(buildNameplateGeometry(values(), 'M0,-700L40000,-700L40000,0L0,0Z')).toEqual({
      issues: { text: { code: 'too_small' } },
      ok: false,
    });
  });

  test.each([
    [60, 20],
    [200, 80],
  ])('builds the %i × %i mm limits', (widthMm, heightMm) => {
    const { cut } = build({ heightMm, widthMm });
    const plate = boundsOf(cut[cut.length - 1]);

    expect(plate.width).toBeCloseTo(widthMm * 10);
    expect(plate.height).toBeCloseTo(heightMm * 10);
  });
});
