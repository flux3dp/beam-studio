import paper from 'paper';

import { detectCollisions } from '../../../../beambox/PathPreview/AssemblyLab/collision';
import { collisionInput } from '../../../../beambox/PathPreview/AssemblyLab/kinematics';
import { previewParts } from '../../assemblyPreview';

import { build } from './build';
import { project, vehicleCount } from './catalog';

jest.mock('../../../../beambox/PathPreview/AssemblyLab/view', () => ({ createView: jest.fn() }));

const roadStyles = [0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11];
const defaults = Object.fromEntries(project.fields.map(({ initial, key }) => [key, initial]));
const create = (patch: Record<string, number>) =>
  build({ lines: [], outline: jest.fn(), values: { ...defaults, ...patch } })!;
const path = (pathData: string) => new paper.Path({ insert: false, pathData });

beforeAll(() => paper.setup(document.createElement('canvas')));
beforeEach(() => jest.clearAllMocks());

describe.each([0, 1])('Construction %i', (construction) => {
  describe.each(roadStyles)('Rolling vehicle %i', (style) => {
    test('fits a compact bed and assembles each cut exactly once without interference', () => {
      const kit = create({ construction, style });
      const pieces = previewParts(kit);
      const library = new Map(pieces.map((p) => [p.id, p]));
      const instances = pieces.map((p) => ({ ...p.kit!.pose, anchors: [], id: p.id, partId: p.id }));
      const input = collisionInput({ id: 'G55', instances, joints: [], name: 'G55' }, library);

      expect(kit.widthMm).toBeLessThanOrEqual(300);
      expect(kit.heightMm).toBeLessThanOrEqual(210);
      expect(pieces).toHaveLength(vehicleCount({ ...defaults, construction, style }));
      expect(kit.parts!.flatMap(({ cuts }) => cuts).sort((a, b) => a - b)).toEqual(kit.cut.map((_, i) => i));
      expect(detectCollisions(input)).toEqual([]);
    });

    test.each([
      { axle: 5, inset: 24, kerf: 0, length: 92, play: 0.8, rim: 0, stock: 2, wheel: 24 },
      { axle: 2, inset: 18, kerf: 0.4, length: 160, play: 0.2, rim: 1, stock: 6, wheel: 38 },
    ])('drills aligned bores and keeps all marks inside their parts at %o', (patch) => {
      const kit = create({ ...patch, construction, style });
      const paths = kit.cut.map(path);
      const { axle, inset, kerf, length, play, stock, wheel } = patch;

      for (const [i, p] of paths.entries()) {
        expect(p.closed).toBe(true);
        expect(p.getIntersections(p)).toHaveLength(0);
        expect(paths.slice(i + 1).some((q) => p.intersects(q))).toBe(false);
      }

      for (const mark of kit.engrave.map(path)) {
        expect(mark.closed).toBe(true);
        expect(paths.filter((p) => p.intersects(mark)).map((p) => [p.pathData, mark.pathData])).toEqual([]);
        expect(paths.filter((p) => p.contains(mark.bounds.center))).toHaveLength(1);
      }

      for (const { cuts, name, position } of kit.parts!) {
        const body = name.startsWith('Body');

        if (!body && !name.startsWith('Wheel') && !name.startsWith('Spacer')) continue;

        const outer = paths[cuts.at(-1)!].bounds;
        const bores = cuts.slice(body ? -3 : -2, -1);

        for (const index of bores) {
          const hole = paths[index].bounds;

          expect(hole.width / 10 + kerf).toBeCloseTo(axle + (body ? play : 0));
          expect(Math.abs((hole.center.x - outer.center.x) / 10 + position[0])).toBeCloseTo(length / 2 - inset);
          expect(position[2] + (outer.center.y - hole.center.y) / 10).toBeCloseTo(wheel / 2);
        }

        if (!body) {
          expect(Math.abs(position[1])).toBeCloseTo(
            (construction ? 3 * stock : defaults.width / 2) + (name.startsWith('Wheel') ? 1.5 : 0.5) * stock + 0.5,
          );
        }
      }
    });
  });
});

test('rim engraving is independent of cut geometry and fractional stock yields exact hardware', () => {
  const plain = create({ rim: 2 });
  const rally = create({ rim: 1 });
  const dimensions = { ...defaults, construction: 1, stock: 2.3 };

  expect(rally.cut).toEqual(plain.cut);
  expect(rally.engrave).toHaveLength(plain.engrave.length + 40);
  expect(project.feedback!(dimensions)![0]).toContain('24 mm');
  expect(project.instructions!(dimensions)[0][1]).toContain('24 mm');
  expect(project.feedback!(dimensions)![0]).toContain('66 mm');
});

test.each(roadStyles)('all axle positions clear the side decoration on style %i', (style) => {
  for (let length = 92; length <= 160; length++) {
    const kit = create({ axle: 5, construction: 1, kerf: 0, length, play: 0.8, rim: 2, style });
    const side = kit.parts![0];
    const skin = path(kit.cut[side.cuts.at(-1)!]).bounds;
    const marks = kit.engrave.map(path).filter((p) => skin.contains(p.bounds));
    const bores = side.cuts.slice(-3, -1).map((i) => path(kit.cut[i]));

    expect(marks.length).toBeGreaterThan(0);

    // Only the two hole centres change when the inset changes.
    for (const hole of bores) {
      const rear = hole.position.x < skin.center.x;

      for (let inset = 18; inset <= 24; inset++) {
        hole.position.x = skin.left + (rear ? inset : length - inset) * 10;
        expect(marks.some((m) => m.intersects(hole))).toBe(false);
      }
    }
  }
});

describe.each(roadStyles)('Keyed body %i', (style) => {
  test.each([
    { axle: 2, fit: 0, inset: 18, kerf: 0, length: 92, play: 0.2, stock: 2, wheel: 24, width: 34 },
    { axle: 3, fit: 0, inset: 22, kerf: 0.15, length: 110, play: 0.4, stock: 3, wheel: 30, width: 38 },
    { axle: 5, fit: 0.25, inset: 24, kerf: 0.4, length: 160, play: 0.8, stock: 6, wheel: 38, width: 64 },
    { axle: 5, fit: 0.25, inset: 24, kerf: 0.4, length: 92, play: 0.8, stock: 6, wheel: 38, width: 34 },
  ])('matches all twelve tabs to solid stock and supports rolling at %o', (params) => {
    const { axle, fit, inset, kerf, length, play, stock, wheel, width } = params;
    const kit = create({ ...params, style });
    const cuts = kit.cut.map(path);
    const parts = kit.parts!;
    const ground = wheel / 2 - 7.5;

    expect(length - 2 * inset - wheel).toBeGreaterThanOrEqual(6);
    expect(ground - play / 2).toBeGreaterThan(3);
    expect(parts[2].position[2] - stock / 2 - wheel / 2 - (axle + play) / 2).toBeGreaterThan(3);
    expect(project.feedback!({ ...defaults, ...params, style })![0]).toContain(`× ${width + 4 * stock + 1} mm`);
    for (const spread of [false, true]) {
      const pieces = previewParts(kit, spread);
      const library = new Map(pieces.map((p) => [p.id, p]));
      const instances = pieces.map((p) => ({ ...p.kit!.pose, anchors: [], id: p.id, partId: p.id }));

      expect(detectCollisions(collisionInput({ id: 'G55', instances, joints: [], name: 'G55' }, library))).toEqual([]);
    }
    for (const [i, side] of parts.slice(0, 2).entries()) {
      const outer = cuts[side.cuts.at(-1)!];
      const slots = side.cuts.slice(style === 8 ? -9 : -7, -3).map((index) => cuts[index].bounds);

      if (style !== 8) {
        // Recover both open roof sockets from the actual side contour,
        // including the mirrored side. Check both flanks and the bottom.
        const depth = (stock + fit) * 10;
        const bottom = outer.bounds.top + depth;
        const corners = outer.segments
          .map((s) => s.point)
          .filter((p) => Math.abs(p.y - bottom) < 0.001)
          .sort((a, b) => a.x - b.x);

        for (const offset of [0, 2]) {
          const a = corners[offset],
            b = corners[offset + 1];

          expect((b.x - a.x) / 10).toBeCloseTo(6 + fit);
          for (const c of [a, b]) {
            expect(outer.getNearestPoint(c.subtract(new paper.Point(0, depth))).getDistance(c)).toBeCloseTo(depth);
          }
          slots.splice(2 + offset / 2, 0, new paper.Rectangle(a.x, outer.bounds.top, b.x - a.x, depth));
        }
      }

      const skin = side.cuts.slice(0, -1).map((index) => cuts[index]);

      for (const [j, inner] of skin.entries()) {
        for (const other of [...skin.slice(j + 1), outer]) {
          const distance = inner.segments.map(({ point }) => other.getNearestPoint(point).getDistance(point));

          expect(Math.min(...distance) / 10 - kerf).toBeGreaterThan(1.95);
        }
      }
      for (const [j, slot] of slots.entries()) {
        const cross = parts[[2, 2, 3, 3, 4, 5][j]];
        const shape = cuts[cross.cuts.at(-1)!];
        const horizontal = j < 4;
        const x = ((slot.center.x - outer.bounds.center.x) * (i ? -1 : 1)) / 10;
        const z = ground + (outer.bounds.bottom - slot.center.y) / 10;
        const run = horizontal ? x - cross.position[0] : (z - cross.position[2]) * (j === 4 ? 1 : -1);
        const center = shape.bounds.center.x + run * 10;
        const edge = i ? shape.bounds.top : shape.bounds.bottom;
        const corners = shape.segments
          .map((s) => s.point)
          .filter((p) => Math.abs(p.y - edge) < 0.001 && Math.abs(p.x - center) < 55);

        expect(shape.bounds.height / 10).toBeCloseTo(width);
        expect(horizontal ? z + (style !== 8 && j >= 2 ? fit / 2 : 0) : x).toBeCloseTo(
          cross.position[horizontal ? 2 : 0],
        );
        expect((horizontal ? slot.height : slot.width) / 10).toBeCloseTo(stock + fit);
        expect(corners).toHaveLength(2);
        expect((corners[0].x + corners[1].x) / 2).toBeCloseTo(center);
        expect((horizontal ? slot.width : slot.height) / 10 - Math.abs(corners[0].x - corners[1].x) / 10).toBeCloseTo(
          fit,
        );
      }
    }
  });
});

test.each(roadStyles)('construction %i changes the BOM, stock usage and mating parts', (style) => {
  const stacked = { ...defaults, construction: 1, style };
  const hollow = { ...defaults, construction: 0, style };
  const alt = { ...hollow, width: 56 };
  const guide = (v: typeof hollow) =>
    project.instructions!(v)
      .map((step) => step[0])
      .join(' ');

  expect(guide(stacked)).toContain('31 mm');
  expect(guide(hollow)).toContain('51 mm');
  expect(guide(alt)).toContain('69 mm');
  expect(create(stacked).cut).toEqual(create({ ...stacked, fit: 0.25, width: 62 }).cut);
  for (const v of [stacked, hollow, alt]) {
    const kit = create(v);
    const pieces = kit.parts!;
    const panelArea = pieces.slice(0, -8).reduce((sum, p) => {
      const b = path(kit.cut[p.cuts.at(-1)!]).bounds;

      return sum + (b.width * b.height) / 10000;
    }, 0);

    expect(guide(v)).toContain(`${Math.ceil(panelArea - 0.000001)} cm²`);
    for (const spacer of pieces.filter((p) => p.name.startsWith('Spacer'))) {
      const skin = pieces[0];
      const gap = Math.abs(spacer.position[1]) - Math.abs(skin.position[1]) - v.stock;

      expect(gap).toBeCloseTo(0.5);
    }
  }
});

describe.each(roadStyles)('Laminated body %i', (style) => {
  test.each(['min', 'initial', 'max'] as const)('dry-fits layers and wheel stacks at %s dimensions', (key) => {
    const dimensions = Object.fromEntries(project.fields.map((field) => [field.key, field[key]]));
    const kit = create({ ...dimensions, construction: 1, style });
    const cuts = kit.cut.map(path);
    const side = kit.parts![0].cuts.map((i) => cuts[i]);
    const { kerf } = dimensions;

    for (const [i, hole] of side.slice(0, -1).entries()) {
      for (const other of side.slice(i + 1)) {
        const distance = hole.segments.map(({ point }) => other.getNearestPoint(point).getDistance(point));

        expect(Math.min(...distance) / 10 - kerf).toBeGreaterThan(1.95);
      }
    }
    for (const spread of [false, true]) {
      const pieces = previewParts(kit, spread);
      const library = new Map(pieces.map((p) => [p.id, p]));
      const instances = pieces.map((p) => ({ ...p.kit!.pose, anchors: [], id: p.id, partId: p.id }));

      expect(detectCollisions(collisionInput({ id: 'G55', instances, joints: [], name: 'G55' }, library))).toEqual([]);
    }
  });
});
