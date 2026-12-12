import { readFileSync } from 'fs';
import { resolve } from 'path';

import type { Font } from 'fontkit';
import { create } from 'fontkit';
import paper from 'paper';

import { outlineText } from '../../../dialogs/RecipeGenerator/builders/text';
import type { ProjectId } from '../types';

import { builders } from './builders';
import { projects } from './catalog';

const font = create(
  readFileSync(resolve(__dirname, '../../../../../assets/assets/fonts/Montserrat-Medium.ttf')),
) as Font;

const build = (id: ProjectId, patch: Record<string, number> = {}) => {
  const project = projects.find((p) => p.id === id)!;
  const defaults = Object.fromEntries(project.fields.map(({ initial, key }) => [key, initial]));

  return builders[id]!({
    lines: [],
    outline: (text) => {
      if (project.numbered) return outlineText(font, text);

      throw new Error('Unexpected font access');
    },
    values: { ...defaults, ...patch },
  });
};
const path = (pathData: string) => new paper.Path({ insert: false, pathData });
const cut = (id: ProjectId, patch?: Record<string, number>) => build(id, patch)!.cut.map(path);

describe('Workshop project geometry', () => {
  beforeAll(() => paper.setup(document.createElement('canvas')));

  const limits = ['initial', 'min', 'max'] as const;

  test.each(projects.flatMap(({ fields, id }) => limits.map((limit) => ({ fields, id, limit }))))(
    '$id has closed, non-crossing cuts at the reported size for $limit inputs',
    ({ fields, id, limit }) => {
      const patch = Object.fromEntries(fields.map((field) => [field.key, field[limit]]));
      const { cut: data, engrave, heightMm, widthMm } = build(id, patch)!;
      const paths = data.map(path);

      if (limit === 'initial') {
        expect(widthMm).toBeLessThanOrEqual(300);
        expect(heightMm).toBeLessThanOrEqual(200);
      }

      expect(Math.min(...paths.map((p) => p.bounds.x))).toBeCloseTo(0);
      expect(Math.min(...paths.map((p) => p.bounds.y))).toBeCloseTo(0);
      expect(Math.max(...paths.map((p) => p.bounds.right))).toBeCloseTo(widthMm * 10);
      expect(Math.max(...paths.map((p) => p.bounds.bottom))).toBeCloseTo(heightMm * 10);

      paths.forEach((p, i) => {
        expect(p.closed).toBe(true);
        expect(Math.abs(p.area)).toBeGreaterThan(1);
        expect(p.getIntersections(p).length).toBe(0);
        expect(paths.slice(i + 1).some((other) => other.intersects(p))).toBe(false);
      });

      for (const pathData of engrave) {
        const mark = new paper.CompoundPath({ insert: false, pathData });

        expect(mark.closed).toBe(true);
        expect(paths.some((p) => p.intersects(mark))).toBe(false);
        expect(paths.filter((p) => p.contains(mark.bounds.center))).toHaveLength(1);
      }
      expect(paper.project.activeLayer.children).toHaveLength(0);
    },
  );

  test('pencil clearance applies once per dimension and the webs retain their width', () => {
    const [a, b, outer] = cut('G07', { allowance: 0.5, rows: 2, web: 4 });

    expect(a.bounds.width).toBeCloseTo(1785);
    expect(a.bounds.height).toBeCloseTo(80);
    expect(b.bounds.y - a.bounds.bottom).toBeCloseTo(40);
    expect(outer.contains(b.bounds.center)).toBe(true);
  });

  test('the rings and both solid plates share one pivot with working clearance', () => {
    const paths = cut('G09', { play: 0.3, post: 4, rings: 3 });
    const pivots = paths.slice(0, 8).filter((p) => p.bounds.width < 50);

    expect(paths).toHaveLength(13);
    expect(pivots).toHaveLength(5);
    for (const plate of paths.slice(-5)) {
      const pivot = pivots.find((p) => plate.contains(p.bounds.center))!;

      expect(pivot.bounds.width).toBeCloseTo(43);
      expect(pivot.bounds.left - plate.bounds.left).toBeCloseTo(50);
      expect(pivot.bounds.center.y).toBeCloseTo(plate.bounds.center.y);
    }
    expect(build('G09', { wall: 12, width: 40 })).toBeNull();
  });

  test('a 3 by 2 grid preserves equal clear widths even with adjusted half-laps', () => {
    const [a, b, c] = cut('G10', { depth: 90, fit: -0.2, rows: 2, stock: 3, width: 156 });

    expect(a.bounds.width).toBeCloseTo(1560);
    expect(b.bounds.width).toBeCloseTo(900);
    expect(c.bounds.width).toBeCloseTo(900);
    expect(a.segments.slice(1, 5).map((s) => Math.round(s.point.x))).toEqual([501, 501, 529, 529]);
    expect(a.segments[2].point.y).toBeCloseTo(a.bounds.height / 2);
    expect(build('G10', { columns: 10, width: 60 })).toBeNull();
  });

  test('each display foot matches a mortise and the hole count follows pairs and rows', () => {
    const paths = cut('G16', { fit: 0.1, pairs: 3, rows: 2, stock: 4 });
    const [right, left, panel] = paths.slice(-4);

    expect(paths).toHaveLength(16);
    for (const slot of [left, right]) {
      expect(slot.bounds.height).toBeCloseTo(41);
      for (const x of [slot.bounds.x, slot.bounds.right]) {
        expect(panel.segments.some((s) => s.point.equals(new paper.Point(x, panel.bounds.bottom)))).toBe(true);
      }
    }
  });

  test('both cradles share a profile and fit the tab locations in the base', () => {
    const [a, b, c, d, side, other, base] = cut('G17', { fit: 0.1, phone: 14, span: 50, stock: 5 });

    expect(side.area).toBeCloseTo(other.area);
    expect(a.bounds.width).toBeCloseTo(51);
    expect(b.bounds.x - a.bounds.x).toBeCloseTo(500);
    for (const hole of [a, b, c, d]) {
      expect(base.contains(hole.bounds.center)).toBe(true);
      for (const x of [hole.bounds.top, hole.bounds.bottom]) {
        expect(side.segments.some((s) => s.point.equals(new paper.Point(x, side.bounds.bottom)))).toBe(true);
      }
    }
    expect(side.firstSegment.point.getDistance(side.lastSegment.point)).toBeCloseTo(150);
  });

  test('the gauge steps symmetrically around the sheet size and rejects unusable slots', () => {
    const [gauge] = cut('G18', { each: 1, step: 0.05, stock: 3 });

    for (const [index, width] of [29.5, 30, 30.5].entries()) {
      expect(gauge.curves[index * 4 + 2].length).toBeCloseTo(width);
    }
    expect(build('G18', { step: 0.3, stock: 1 })).toBeNull();
  });

  test('round pockets leave a solid web after the finger relief', () => {
    const [a, b] = cut('G19', { allowance: 0.2, diameter: 40, web: 5 });

    expect(a.bounds.height).toBeCloseTo(402, 0);
    expect(a.bounds.width).toBeCloseTo(492, 0);
    expect(b.bounds.x - a.bounds.right).toBeCloseTo(50, 0);
  });

  test('each guide has a distinct tangent arc and matching ring hole', () => {
    const paths = cut('G20', { first: 3.5, hole: 4, step: 2 });

    paths.slice(4).forEach((guide, i) => {
      expect(paths[i].bounds.width).toBeCloseTo(40);
      expect(guide.bounds.width - guide.curves[0].length).toBeCloseTo(35 + 20 * i);
    });
  });
});
