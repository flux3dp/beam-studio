import { readFileSync } from 'fs';
import { resolve } from 'path';

import type { Font } from 'fontkit';
import { create } from 'fontkit';
import paper from 'paper';
import { Quaternion, Vector3 } from 'three';

import { recipeSheets } from '@core/helpers/generator/recipeKit';

import { detectCollisions } from '../../../beambox/PathPreview/AssemblyLab/collision';
import { collisionInput } from '../../../beambox/PathPreview/AssemblyLab/kinematics';
import { outlineText } from '../../../dialogs/RecipeGenerator/builders/text';
import { previewParts } from '../assemblyPreview';
import type { ProjectId } from '../types';

import { builders } from './builders';
import { projects } from './catalog';

jest.mock('../../../beambox/PathPreview/AssemblyLab/view', () => ({ createView: jest.fn() }));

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

beforeAll(() => paper.setup(document.createElement('canvas')));
beforeEach(() => jest.clearAllMocks());

describe('Workshop project geometry', () => {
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
    // Four 8 mm openings and three 2.8 mm dividers exactly fill 40.4 mm.
    expect(build('G10', { columns: 4, stock: 2.8, width: 40.4 })).not.toBeNull();
    expect(build('G10', { columns: 4, stock: 2.8, width: 40.3 })).toBeNull();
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

  test.each([
    [1.13, 0.21],
    [1.16, 0.22],
    [1.1, 0.2],
  ])('accepts the exact minimum slot at stock %s, step %s', (stock, step) => {
    const [gauge] = cut('G18', { each: 3, step, stock });

    expect(gauge.curves[2].length).toBeCloseTo(5);
    expect(build('G18', { each: 3, step, stock: stock - 0.01 })).toBeNull();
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

const kits: Array<[ProjectId, Record<string, number>, number]> = [
  ['G09', {}, 6],
  ['G09', { rings: 1, stock: 2.8 }, 3],
  ['G09', { rings: 10, stock: 5 }, 12],
  ['G10', {}, 4],
  ['G10', { columns: 4, depth: 89.5, height: 25.5, rows: 3, stock: 3.15 }, 5],
  ['G10', { columns: 6, fit: 0.2, rows: 2, stock: 4 }, 6],
  ['G10', { columns: 9, depth: 400, height: 48.5, rows: 5, stock: 3.45, width: 550 }, 12],
  ['G16', {}, 2],
  ['G16', { pairs: 1, rows: 1, stock: 2 }, 2],
  ['G16', { fit: 0.15, pairs: 6, rows: 5, stock: 4.5 }, 2],
  ['G16', { pairs: 10, pitch: 47.5, rows: 5, stock: 3.15 }, 2],
  ['G17', { height: 121.4, stock: 2.85 }, 3],
  ['G17', { angle: 72, height: 100.2, mode: 1, stock: 3.15 }, 2],
  ['G20', {}, 4],
  ['G20', { first: 7.5, step: 3.5, stock: 2.25 }, 4],
  ['G52', { depth: 88.1, mode: 1, rise: 41.3, stock: 3.65, windows: 5 }, 7],
];

function collisions(id: ProjectId, pieces: ReturnType<typeof previewParts>) {
  const library = new Map(pieces.map((p) => [p.id, p]));
  const instances = pieces.map((p) => ({ ...p.kit!.pose, anchors: [], id: p.id, partId: p.id }));
  const input = collisionInput({ id, instances, joints: [], name: id }, library);

  return detectCollisions(input);
}

test('undersized lap joints still register a real interference at every crossing', () => {
  const plan = build('G10', { columns: 4, fit: -0.2, rows: 3 })!;

  expect(collisions('G10', previewParts(plan))).toHaveLength(6);
});

test.each(kits)('%s assigns every cut and assembles without interference for %o', (id, patch, count) => {
  const plan = build(id, patch)!;
  const pieces = previewParts(plan);

  expect(recipeSheets(plan).flat()).toHaveLength(plan.cut.length);
  expect(pieces).toHaveLength(count);

  expect(collisions(id, pieces)).toEqual([]);

  for (const piece of pieces) expect(piece.depth).toBeCloseTo(patch.stock ?? 3);

  if (id === 'G16') {
    expect(pieces[0].sheets[0].contours).toHaveLength(3);
    expect(pieces[1].sheets[0].contours).toHaveLength(1 + 2 * (patch.pairs ?? 4) * (patch.rows ?? 3));
  }

  if (id === 'G09' || id === 'G20') {
    const pivots = plan.parts!.map(({ cuts, position, rotation }) => {
      const hole = path(plan.cut[cuts[0]]).bounds.center;
      const center = path(plan.cut[cuts.at(-1)!]).bounds.center;
      const local = new Vector3((hole.x - center.x) / 10, (center.y - hole.y) / 10, 0);

      return local.applyQuaternion(new Quaternion(...rotation)).add(new Vector3(...position));
    });

    for (const pivot of pivots) {
      expect(pivot.x).toBeCloseTo(pivots[0].x, 5);
      expect(pivot.y).toBeCloseTo(pivots[0].y, 5);
    }
  }
});

test('five windows can use the full four millimetre opening at the exact depth limit', () => {
  const data = { height: 48, rise: 18, stock: 3.6, width: 60, windows: 5 };

  expect(build('G52', { ...data, depth: 52.4 })).not.toBeNull();
  expect(build('G52', { ...data, depth: 52.3 })).toBeNull();
});
