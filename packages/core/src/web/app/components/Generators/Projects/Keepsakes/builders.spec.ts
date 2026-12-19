import { readFileSync } from 'fs';
import { resolve } from 'path';

import type { Font } from 'fontkit';
import { create } from 'fontkit';
import paper from 'paper';

import { compound, withPaperProject } from '../../../dialogs/RecipeGenerator/builders/geometry';
import { outlineText } from '../../../dialogs/RecipeGenerator/builders/text';
import type { ProjectId } from '../types';

import { builders } from './builders';
import { projects } from './catalog';

const font = create(
  readFileSync(resolve(__dirname, '../../../../../assets/assets/fonts/Montserrat-Medium.ttf')),
) as Font;
const outline = (text: string) => outlineText(font, text);

const build = (id: ProjectId, patch: Record<string, number> = {}, text?: string, draw = outline) => {
  const { fields, text: initial } = projects.find((project) => project.id === id)!;
  const lines = (text ?? initial!.initial).split('\n');
  const values = { ...Object.fromEntries(fields.map((field) => [field.key, field.initial])), ...patch };

  return withPaperProject(() => builders[id]!({ lines, outline: draw, values }));
};

describe('Keepsakes', () => {
  beforeAll(() => paper.setup(document.createElement('canvas')));
  beforeEach(() => jest.clearAllMocks());

  const sizes = projects.flatMap(({ fields, id }) => {
    const dimensions = fields.filter(({ unit }) => unit !== 'count');
    const limits = (bound: 'max' | 'min') => Object.fromEntries(dimensions.map((field) => [field.key, field[bound]]));

    return [
      { id, size: 'default', values: {} },
      { id, size: 'minimum', values: limits('min') },
      { id, size: 'maximum', values: limits('max') },
    ];
  });

  test.each(sizes)('$id ($size) has closed, distinct cuts and all ink on material', ({ id, values }) => {
    const plan = build(id, values)!;
    const cuts = plan.cut.map((pathData) => new paper.Path({ insert: false, pathData }));
    const bounds = compound(plan.cut.join('')).bounds;

    expect(bounds.left).toBeCloseTo(0);
    expect(bounds.top).toBeCloseTo(0);
    expect(bounds.width).toBeCloseTo(plan.widthMm * 10);
    expect(bounds.height).toBeCloseTo(plan.heightMm * 10);
    cuts.forEach((cut, index) => {
      expect(cut.closed).toBe(true);
      expect(Math.abs(cut.area)).toBeGreaterThan(1);
      expect(cut.getCrossings(cut)).toHaveLength(0);
      expect(cuts.slice(0, index).some((other) => cut.intersects(other))).toBe(false);
    });
    plan.engrave.map(compound).forEach((ink) => {
      expect(cuts.some((cut) => ink.intersects(cut))).toBe(false);
      ink.children.forEach((path) => {
        expect(cuts.filter((cut) => cut.contains((path as paper.Path).firstSegment.point))).toHaveLength(1);
      });
    });
  });

  test('the pet ring fits the shield and has enough material above it', () => {
    expect(build('G04', { hole: 8, width: 28 })).toBeNull();
    expect(compound(build('G04', { hole: 6 })!.cut[0]).bounds.width).toBeCloseTo(60);
  });

  test('both keychain holes align after centring the two plates', () => {
    const [a, b, face, base] = build('G08', { hole: 6, inset: 3 })!.cut.map((d) => compound(d).bounds);

    expect(a.center.subtract(face.center).equals(b.center.subtract(base.center))).toBe(true);
    expect(a.width).toBeCloseTo(60);
    expect(b.width).toBeCloseTo(60);
    expect(base.width - face.width).toBeCloseTo(60);
    expect(build('G08', { height: 20, hole: 8, inset: 6 })).toBeNull();
  });

  test('the marker has a clear side opening at the requested height', () => {
    const plan = build('G12', { gap: 10 }, 'A\nB')!;
    const first = compound(plan.cut[0]);

    expect(plan.cut).toHaveLength(2);
    expect(first.contains(new paper.Point(70, 81))).toBe(false);
    expect(first.contains(new paper.Point(70, 79))).toBe(true);
    expect(first.contains(new paper.Point(70, 179))).toBe(false);
    expect(first.contains(new paper.Point(70, 181))).toBe(true);
    expect(build('G12', { gap: 18, height: 20 })).toBeNull();
  });

  test('packs a wide ticket batch to the bed without scaling it or losing serials', () => {
    const plan = withPaperProject(() =>
      builders.G13!({
        lines: ['Night'],
        outline,
        values: { count: 7, height: 60, start: 1, width: 140 },
        workarea: { height: 375, width: 400 },
      }),
    )!;

    expect(plan).toMatchObject({ heightMm: 249, widthMm: 283 });
    expect(plan.cut).toHaveLength(7);
    expect(plan.pages).toBeUndefined();
  });

  test('ticket serials start at the supplied number and roll over', () => {
    const draw = jest.fn(outline);

    expect(build('G13', { count: 3, start: 998 }, 'Night', draw)!.cut).toHaveLength(3);
    expect(draw.mock.calls.flat()).toEqual(['Night', '998', '999', '1000']);
  });

  test('the strap slot fits the luggage tag', () => {
    const slot = compound(build('G14', { slotHeight: 4, slotWidth: 22 }, 'Ada')!.cut[0]).bounds;

    expect(slot.width).toBeCloseTo(220);
    expect(slot.height).toBeCloseTo(40);
    expect(build('G14', { slotWidth: 58 })).toBeNull();
  });

  test('a landscape photo has the chosen opening and border', () => {
    const [opening, edge] = build('G15', { border: 10, openingHeight: 90, openingWidth: 150 })!.cut.map(
      (d) => compound(d).bounds,
    );

    expect(opening.width).toBeCloseTo(1500);
    expect(opening.height).toBeCloseTo(900);
    expect(edge.bottom - opening.bottom).toBeCloseTo(100);
    expect(edge.width - opening.width).toBeCloseTo(200);
    expect(build('G15', { openingWidth: 35 }, 'W'.repeat(40))).toBeNull();
  });
});
