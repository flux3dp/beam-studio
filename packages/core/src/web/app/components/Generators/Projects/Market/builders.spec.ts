import { readFileSync } from 'fs';
import { resolve } from 'path';

import { create } from 'fontkit';
import paper from 'paper';

import { detectCollisions } from '../../../beambox/PathPreview/AssemblyLab/collision';
import { collisionInput } from '../../../beambox/PathPreview/AssemblyLab/kinematics';
import { outlineText } from '../../../dialogs/RecipeGenerator/builders/text';
import { previewParts } from '../assemblyPreview';
import type { ProjectId } from '../types';

import { builders } from './builders';
import { projects } from './catalog';

jest.mock('../../../beambox/PathPreview/AssemblyLab/view', () => ({ createView: jest.fn() }));

const face = create(readFileSync(resolve(__dirname, '../../../../../assets/assets/fonts/Montserrat-Medium.ttf')));

if (!('layout' in face)) throw new Error('Expected a single Montserrat font');

const build = (id: ProjectId, patch: Record<string, number> = {}, text?: string) => {
  const project = projects.find((p) => p.id === id)!;
  const defaults = Object.fromEntries(project.fields.map(({ initial, key }) => [key, initial]));

  return builders[id]!({
    lines: (text ?? project.text?.initial)?.split('\n') ?? [],
    outline: (label) => outlineText(face, label),
    values: { ...defaults, ...patch },
  });
};

const path = (pathData: string) => new paper.Path({ insert: false, pathData });
const mark = (pathData: string) => new paper.CompoundPath({ insert: false, pathData });

describe('Craft, shop and game plans', () => {
  beforeAll(() => paper.setup(document.createElement('canvas')));

  const limits = ['initial', 'min', 'max'] as const;

  test.each(projects.flatMap(({ fields, id }) => limits.map((limit) => ({ fields, id, limit }))))(
    '$id keeps cuts separate and all engraving on solid material at $limit',
    ({ fields, id, limit }) => {
      const patch = Object.fromEntries(fields.map((field) => [field.key, field[limit]]));
      const { cut, engrave, heightMm, widthMm } = build(id, patch)!;
      const paths = cut.map(path);

      if (limit === 'initial') {
        expect(widthMm).toBeLessThanOrEqual(300);
        expect(heightMm).toBeLessThanOrEqual(210);
      } else {
        expect(cut).not.toEqual(build(id)!.cut);
      }

      expect(Math.min(...paths.map((p) => p.bounds.x))).toBeCloseTo(0);
      expect(Math.min(...paths.map((p) => p.bounds.y))).toBeCloseTo(0);
      expect(Math.max(...paths.map((p) => p.bounds.right))).toBeCloseTo(widthMm * 10);
      expect(Math.max(...paths.map((p) => p.bounds.bottom))).toBeCloseTo(heightMm * 10);
      paths.forEach((p, i) => {
        expect(p.closed).toBe(true);
        expect(Math.abs(p.area)).toBeGreaterThan(1);
        expect(p.getIntersections(p)).toHaveLength(0);
        expect(paths.slice(i + 1).some((other) => other.intersects(p))).toBe(false);
      });
      for (const item of engrave.map(mark)) {
        expect(item.closed).toBe(true);

        const nearby = paths.filter((p) => p.bounds.intersects(item.bounds));

        expect(nearby.some((p) => p.intersects(item))).toBe(false);
        expect(nearby.filter((p) => p.contains(item.bounds.center))).toHaveLength(1);
      }
      expect(paper.project.activeLayer.children).toHaveLength(0);
    },
  );

  test('warp slots align across both ends and follow the specified pitch', () => {
    const [opening, frame] = build('G31', { pitch: 5, threads: 7 })!.cut.map(path);

    expect(opening.bounds.width).toBeCloseTo(1700);
    for (let i = 0; i < 7; i++) {
      for (const x of [40, frame.bounds.width - 40]) {
        expect(frame.contains(new paper.Point(x, 180 + 50 * i))).toBe(false);
        expect(frame.contains(new paper.Point(x, 205 + 50 * i))).toBe(true);
      }
    }
    expect(build('G31', { pitch: 3, slot: 2 })).toBeNull();
    expect(build('G32', { petals: 11, radius: 22 })).toBeNull();
    expect(build('G32', { petals: 5 })!.cut).toHaveLength(7);
  });

  test('post spacing and the raised hook profile are measured from the actual openings', () => {
    const [left, right] = build('G33', { spacing: 31 })!.cut.map(path);
    const [hook] = build('G34', { hook: 12, slot: 39 })!.cut.map(path);

    expect(right.bounds.center.x - left.bounds.center.x).toBeCloseTo(310);
    expect(hook.bounds.width).toBeCloseTo(390);
    expect(hook.bounds.height).toBeCloseTo(120);
    expect(build('G33', { spacing: 40, width: 36 })).toBeNull();
    expect(build('G34', { slot: 35, width: 38 })).toBeNull();
  });

  test('each slot crosses two adjacent gift card edges with clearance beyond both', () => {
    const slots = build('G35', { depth: 10, height: 50, margin: 8, width: 90 })!.cut.slice(0, 4).map(path);

    for (const x of [80, 980]) {
      for (const y of [260, 760]) {
        const dx = x === 80 ? 1 : -1;
        const dy = y === 260 ? 1 : -1;
        const points = [
          [0, 100],
          [100, 0],
          [-20, 120],
          [120, -20],
        ].map(([u, v]) => new paper.Point(x + dx * u, y + dy * v));

        expect(slots.filter((slot) => points.every((point) => slot.contains(point)))).toHaveLength(1);
      }
    }
    expect(build('G35', { depth: 15, height: 36 })).toBeNull();
  });

  test('stamp circles have blank centers and signs match the stock and slot width', () => {
    const rings = build('G36', { columns: 4 })!.engrave.slice(3).map(mark);

    expect(rings).toHaveLength(8);
    expect(rings.every((ring) => !ring.contains(ring.bounds.center))).toBe(true);

    const paths = build('G37', { fit: -0.2, stock: 5 }, '1\n2\n3\n4')!.cut.map(path);

    expect(paths).toHaveLength(12);
    for (const [i, slot] of paths.slice(0, 4).entries()) {
      const sign = paths[4 + 2 * i];
      const base = paths[5 + 2 * i];

      expect(slot.bounds.height).toBeCloseTo(48);
      expect(base.contains(slot.bounds.center)).toBe(true);
      for (const x of [slot.bounds.left, slot.bounds.right]) {
        expect(sign.segments.some((s) => s.point.getDistance(new paper.Point(x, sign.bounds.bottom)) < 0.001)).toBe(
          true,
        );
      }
    }
    expect(build('G37', { width: 40 }, 'W'.repeat(40))).toBeNull();
    expect(build('G38', { diameter: 36, ribbon: 30 })).toBeNull();
  });

  test.each([0, 0.25, -0.2])('pairs signs with their own slots, preserving the %s mm fit adjustment', (fit) => {
    const result = build('G37', { fit, height: 42, stock: 3.5 }, '1\n2\n3\n4')!;
    const pieces = previewParts(result);
    const instances = pieces.map((p) => ({ ...p.kit!.pose, anchors: [], id: p.id, partId: p.id }));
    const input = collisionInput(
      { id: 'signs', instances, joints: [], name: 'signs' },
      new Map(pieces.map((p) => [p.id, p])),
    );

    expect(pieces).toHaveLength(8);
    for (let i = 0; i < 4; i++) {
      const base = pieces[2 * i];
      const sign = pieces[2 * i + 1];

      expect(base.sheets[0].contours).toHaveLength(2);
      expect(base.depth).toBe(3.5);
      expect(sign.kit!.pose.position).toEqual([...base.kit!.pose.position.slice(0, 2), 22.75]);
      expect(sign.kit!.pose.rotation).toEqual([Math.SQRT1_2, 0, 0, Math.SQRT1_2]);
    }
    expect(detectCollisions(input)).toHaveLength(fit < 0 ? 4 : 0);
  });

  test('a double-nine set includes each unordered pair exactly once, including blanks', () => {
    const { cut, engrave, parts } = build('G39', { max: 9 })!;
    const dots = engrave.map(mark).filter((item) => item.bounds.width > 10);
    const pairs = cut.map(path).map((tile) => {
      const halves = [0, 0];

      for (const item of dots) {
        if (tile.contains(item.bounds.center)) {
          halves[item.bounds.center.x < tile.bounds.center.x ? 0 : 1] += item.children.length;
        }
      }

      return halves.join('-');
    });
    const expected: string[] = [];

    for (let a = 0; a <= 9; a++) {
      for (let b = a; b <= 9; b++) expected.push(`${a}-${b}`);
    }
    expect(pairs).toEqual(expected);
    expect(parts!.map((tile) => tile.name.replace('–', '-'))).toEqual(expected);
    expect(parts!.flatMap((tile) => tile.cuts)).toEqual(cut.map((_, i) => i));
    expect(build('G39', { pip: 7, size: 16 })).toBeNull();
  });

  test('both players can start and every disc fits its square', () => {
    const { cut, engrave, parts } = build('G40', { cell: 30, diameter: 26 })!;
    const tokens = cut.slice(1).map(path);
    const ink = engrave.map(mark);

    const [board, ...pieces] = parts!;
    const placed = pieces.filter((p) => p.position[2] > board.position[2]);

    expect(placed).toHaveLength(9);
    expect(new Set(placed.map((p) => p.position.slice(0, 2).join(','))).size).toBe(9);
    expect(placed.every((p) => p.position.slice(0, 2).every((v) => [-30, 0, 30].includes(v)))).toBe(true);
    expect(pieces.at(-1)!.position[0] - 13).toBeGreaterThan(30 * 1.5 + 8);
    expect(tokens).toHaveLength(10);
    expect(tokens.every((token) => token.bounds.width === 260)).toBe(true);
    expect(tokens.filter((token) => ink.some((item) => item.contains(token.bounds.center)))).toHaveLength(5);
    expect(build('G40', { cell: 30, diameter: 27 })).toBeNull();
  });
});
