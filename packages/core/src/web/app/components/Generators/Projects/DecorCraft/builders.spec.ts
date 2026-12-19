import paper from 'paper';

import { detectCollisions } from '../../../beambox/PathPreview/AssemblyLab/collision';
import { collisionInput } from '../../../beambox/PathPreview/AssemblyLab/kinematics';
import { previewParts } from '../assemblyPreview';
import type { ProjectId } from '../types';

import { builders } from './builders';
import { projects } from './catalog';

jest.mock('../../../beambox/PathPreview/AssemblyLab/view', () => ({ createView: jest.fn() }));

const build = (id: ProjectId, patch: Record<string, number> = {}) => {
  const project = projects.find((p) => p.id === id)!;
  const defaults = Object.fromEntries(project.fields.map(({ initial, key }) => [key, initial]));

  return builders[id]!({
    lines: project.text ? [project.text.initial] : [],
    outline: () => 'M0 0H60V12H0Z',
    values: { ...defaults, ...patch },
  });
};

const path = (pathData: string) => new paper.Path({ insert: false, pathData });
const variations: Array<[ProjectId, number, Record<string, number>, Record<string, number>]> = [
  ['G21', 1, { shaft: 10 }, { diameter: 70, length: 35 }],
  ['G22', 1, { mouth: 120 }, { hole: 32, mouth: 35 }],
  ['G23', 2, { fit: 0.1, stock: 4 }, { hole: 6, stock: 6, width: 40 }],
  ['G24', 3, { tubes: 4 }, { opening: 30, pitch: 32 }],
  ['G25', 1, { petals: 16 }, { diameter: 55, hub: 40 }],
  ['G26', 1, { slot: 25 }, { slot: 45, width: 65 }],
  ['G27', 2, { height: 55 }, { hole: 4, width: 14 }],
  ['G28', 1, { waist: 20 }, { waist: 28, width: 30 }],
  ['G29', 1, { notches: 17 }, { diameter: 60, notches: 80 }],
  ['G30', 1, { holes: 11 }, { hole: 18, pitch: 20 }],
];

describe('Home and craft geometry', () => {
  beforeAll(() => paper.setup(document.createElement('canvas')));

  test.each(variations)(
    '%s keeps closed cuts, interior details and separate pieces at actual size',
    (id, parts, patch, invalid) => {
      const original = build(id)!;
      const changed = build(id, patch)!;

      expect(build(id, invalid)).toBeNull();
      expect(original.widthMm).toBeLessThanOrEqual(300);
      expect(original.heightMm).toBeLessThanOrEqual(210);
      expect(changed.cut).not.toEqual(original.cut);

      const { fields } = projects.find((p) => p.id === id)!;
      const limits = (['min', 'max'] as const).map(
        (limit) => build(id, Object.fromEntries(fields.map((field) => [field.key, field[limit]])))!,
      );

      for (const { cut, engrave, heightMm, widthMm } of [original, changed, ...limits]) {
        const paths = cut.map(path);
        const bodies = paths.slice(-parts);

        expect(Math.min(...bodies.map((p) => p.bounds.left))).toBeCloseTo(0);
        expect(Math.min(...bodies.map((p) => p.bounds.top))).toBeCloseTo(0);
        expect(Math.max(...bodies.map((p) => p.bounds.right))).toBeCloseTo(widthMm * 10);
        expect(Math.max(...bodies.map((p) => p.bounds.bottom))).toBeCloseTo(heightMm * 10);

        paths.forEach((p, i) => {
          expect(p.closed).toBe(true);
          expect(Math.abs(p.area)).toBeGreaterThan(1);
          expect(p.getIntersections(p)).toHaveLength(0);
          expect(paths.slice(i + 1).some((other) => other.intersects(p))).toBe(false);

          const containers = paths.filter((other) => other !== p && other.contains(p.firstSegment.point));

          expect(containers).toHaveLength(bodies.includes(p) ? 0 : 1);

          if (containers.length) expect(bodies).toContain(containers[0]);
        });

        for (const [index, pathData] of engrave.entries()) {
          const mark = new paper.CompoundPath({ insert: false, pathData });

          expect(mark.closed).toBe(true);

          if (id === 'G26') expect(engrave.slice(index + 1).some((other) => mark.intersects(path(other)))).toBe(false);

          expect(paths.some((p) => p.intersects(mark))).toBe(false);
          expect(paths.filter((p) => p.contains(mark.bounds.center))).toHaveLength(1);
        }
      }
      expect(paper.project.activeLayer.children).toHaveLength(0);
    },
  );

  test('broad petals clear the frame and fractional label heights preserve each scallop', () => {
    const petals = build('G25', { diameter: 320, hub: 10, petals: 5, rim: 3 })!.cut.map(path);
    const frame = petals.pop()!;
    const board = build('G30', { band: 14.1 })!.cut.map(path).pop()!;

    expect(petals.some((petal) => frame.intersects(petal))).toBe(false);
    expect(board.getIntersections(board)).toHaveLength(0);
  });

  test('the double noon mark and the quarter hours stay clear of neighbouring dots on an inset dial', () => {
    const marks = build('G21', { diameter: 100, inset: 30, length: 5 })!.engrave.map(path);

    expect(marks).toHaveLength(61);
    marks.forEach((mark, index) => {
      expect(marks.slice(index + 1).some((other) => mark.intersects(other))).toBe(false);
    });
  });

  test('keeps a 5 mm web when the fractional pitch rounds down in binary', () => {
    expect(build('G24', { opening: 11.4, pitch: 16.4 })).not.toBeNull();
    expect(build('G24', { opening: 11.4, pitch: 16.3 })).toBeNull();
  });

  test('the clock indexes all 60 minutes with a double mark at noon', () => {
    const { cut, engrave } = build('G21', { shaft: 10 })!;

    expect(path(cut[0]).bounds.width).toBeCloseTo(100);
    expect(engrave).toHaveLength(61);
  });

  test('both lantern slots fit the adjusted stock and end halfway up', () => {
    const parts = build('G23', { fit: 0.1, stock: 4 })!.cut.slice(-2).map(path);

    for (const part of parts) {
      expect(part.curves[0].length).toBeCloseTo(460);
      expect(part.curves[1].length).toBeCloseTo(41);
    }
    expect(parts[0].firstSegment.point.y).toBeCloseTo(920);
    expect(parts[1].firstSegment.point.y).toBeCloseTo(0);
  });

  test.each(['G23', 'G24'] as const)('%s mates through the slots and still detects an undersized joint', (id) => {
    const buildAssembly = (fit: number) => {
      const plan = build(id, { fit, height: 104, stock: 4, tubes: 5 })!;
      const parts = previewParts(plan);
      const library = new Map(parts.map((p) => [p.id, p]));
      const instances = parts.map((p) => ({ ...p.kit!.pose, anchors: [], id: p.id, partId: p.id }));

      expect(parts.map((p) => p.sheets[0].contours.length)).toEqual(id === 'G23' ? [5, 3] : [10, 1, 1]);
      expect(instances.map((item) => item.position[2])).toEqual(id === 'G23' ? [52, 52] : [106, 54, 54]);

      return detectCollisions(collisionInput({ id, instances, joints: [], name: id }, library));
    };

    expect(buildAssembly(0)).toEqual([]);
    expect(buildAssembly(0.15)).toEqual([]);
    expect(buildAssembly(-0.2)).toHaveLength(id === 'G23' ? 1 : 2);
  });

  test('the four mortises line up with both pairs of tabs', () => {
    const paths = build('G24', { fit: 0.1, stock: 4, tubes: 4 })!.cut.map(path);
    const [left, right] = paths.slice(-2);

    expect(paths).toHaveLength(11);
    for (const [i, slot] of paths.slice(4, 8).entries()) {
      const leg = i < 2 ? left : right;

      expect(slot.bounds.width).toBeCloseTo(41);
      for (const z of [slot.bounds.top, slot.bounds.bottom]) {
        expect(leg.segments.some(({ point }) => point.y === leg.bounds.top && point.x - leg.bounds.left === z)).toBe(
          true,
        );
      }
    }
  });

  test('each pierced leaf reflects its partner, including the three vein cuts', () => {
    const paths = build('G27')!.cut.map(path);

    for (const [a, b] of [
      [1, 5],
      [2, 6],
      [3, 7],
      [8, 9],
    ]) {
      expect(paths[a].area).toBeCloseTo(-paths[b].area);
      expect(paths[a].bounds.center.x + paths[b].bounds.center.x).toBeCloseTo(470);
    }
  });

  test('repeat counts include both rosette rings and one line per thread bundle', () => {
    expect(build('G25', { petals: 16 })!.cut).toHaveLength(33);
    expect(build('G30', { holes: 11 })!.engrave).toHaveLength(11);
  });
});
