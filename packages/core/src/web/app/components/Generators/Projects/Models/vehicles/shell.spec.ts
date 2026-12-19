import paper from 'paper';
import { Quaternion, Vector3 } from 'three';

import { detectCollisions } from '../../../../beambox/PathPreview/AssemblyLab/collision';
import { collisionInput } from '../../../../beambox/PathPreview/AssemblyLab/kinematics';
import { previewParts } from '../../assemblyPreview';
import type { Plan, Values } from '../../types';

import { build } from './build';
import { project } from './catalog';

jest.mock('../../../../beambox/PathPreview/AssemblyLab/view', () => ({ createView: jest.fn() }));

type Piece = NonNullable<Plan['parts']>[number];

const defaults = Object.fromEntries(project.fields.map(({ initial, key }) => [key, initial]));
const roadStyles = [0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11];

const drawing = (patch: Values, width = 300) => {
  const values = { ...defaults, ...patch };
  const kit = build({ lines: [], outline: jest.fn(), values, workarea: { height: 210, width } })!;
  const path = (pathData: string) => new paper.Path({ insert: false, pathData });
  const cuts = kit.cut.map(path);
  const parts = kit.parts!;
  const boundary = (p: Piece) => cuts[p.cuts.at(-1)!];
  const holes = (p: Piece) => p.cuts.slice(0, -1).map((i) => cuts[i]);
  const world = (p: Piece, point: paper.Point) => {
    const local = point.subtract(boundary(p).bounds.center).divide(10);

    return new Vector3(local.x, -local.y, 0)
      .applyQuaternion(new Quaternion(...p.rotation))
      .add(new Vector3(...p.position));
  };

  return { boundary, holes, kit, marks: kit.engrave.map(path), parts, values, world };
};

beforeAll(() => paper.setup(document.createElement('canvas')));
beforeEach(() => jest.clearAllMocks());

describe.each(roadStyles)('Panel layout for vehicle %i', (style) => {
  test('fits every cover before securing the frame', () => {
    const steps = project.instructions!({ ...defaults, construction: 0, style });
    const dry = steps.findIndex(([en, zh]) => en.includes('until all covers fit') && zh.includes('暫不上膠'));
    const close = steps.findIndex(([en, zh]) => en.includes('dry-fit each cover') && zh.includes('斜面試套'));
    const glue = steps.findIndex(([en, zh]) => en.includes('glue the tabs') && zh.includes('榫肩貼合後再點膠'));

    expect(dry).toBeGreaterThan(-1);
    expect(close).toBeGreaterThan(dry);
    expect(glue).toBeGreaterThan(close);
  });

  test.each([0, 1])('preserves the 3 mm nesting margin and webs in construction %i', (construction) => {
    const { boundary, holes, kit, marks, parts, values } = drawing({
      axle: 5,
      construction,
      fit: 0.25,
      inset: 18,
      kerf: 0.4,
      length: 92,
      passenger: Number(style === 7),
      play: 0.8,
      stock: 6,
      style,
      wheel: 38,
      width: 34,
    });
    const boxes = parts.map((piece) => boundary(piece).bounds);
    const minGap = 30 - 0.001;

    for (const [i, piece] of parts.entries()) {
      const outer = boundary(piece);
      const box = boxes[i];

      expect(Math.min(box.left, box.top)).toBeGreaterThanOrEqual(-0.001);
      expect(box.right).toBeLessThanOrEqual(kit.widthMm * 10 + 0.001);
      expect(box.bottom).toBeLessThanOrEqual(kit.heightMm * 10 + 0.001);
      expect(boxes.slice(i + 1).filter((other) => box.expand(2 * minGap).intersects(other))).toEqual([]);

      const openings = holes(piece);

      for (const [j, hole] of openings.entries()) {
        expect(outer.contains(hole.firstSegment.point)).toBe(true);

        const adjacent = [...openings.slice(j + 1), outer];

        for (const edge of adjacent) {
          expect(edge.intersects(hole)).toBe(false);

          // A point halfway between samples can be at most half a step
          // closer to the next cut. Reserve the entire measured kerf.
          const steps = Math.ceil(hole.length / 15);
          let clearance = Infinity;

          for (let k = 0; k < steps; k++) {
            const point = hole.getPointAt((k * hole.length) / steps);

            clearance = Math.min(clearance, point.getDistance(edge.getNearestPoint(point)));
          }
          expect(clearance - hole.length / (2 * steps)).toBeGreaterThan(values.kerf * 10);
        }
      }
    }
    for (const mark of marks) {
      const owners = parts.filter((p) => boundary(p).contains(mark.firstSegment.point));

      expect(owners).toHaveLength(1);

      const [owner] = owners;

      expect(boundary(owner).intersects(mark)).toBe(false);
      expect(holes(owner).some((hole) => hole.contains(mark.firstSegment.point) || hole.intersects(mark))).toBe(false);
    }
  });

  test.each([
    { fit: 0.25, length: 92, stock: 6, width: 34 },
    { fit: 0.1, length: 127, stock: 4.3, width: 51 },
    { fit: 0, length: 160, stock: 2, width: 64 },
  ])('both walls support every closure panel at %o', (dims) => {
    const { boundary, holes, kit, marks, parts, world } = drawing({ ...dims, construction: 0, style });
    const preview = previewParts(kit);
    const library = new Map(preview.map((p) => [p.id, p]));
    const instances = preview.map((p) => ({ ...p.kit!.pose, anchors: [], id: p.id, partId: p.id }));
    const panels = parts
      .slice(0, -8)
      .filter((p) => /^(Bonnet|Front window|Rear window|Rear deck|Front fascia|Rear fascia)$/.test(p.name));

    expect(panels).toHaveLength([6, 5, 4, 6, 6, 4, 0, 5, 5, 4, 4, 5][style]);
    expect(panels.filter((p) => p.name.endsWith('window'))).toHaveLength([5, 9].includes(style) ? 1 : 2);
    for (const panel of panels) {
      const surface = boundary(panel);

      expect(surface.bounds.height / 10).toBeCloseTo(dims.width);

      if (panel.name.endsWith('window')) {
        expect(holes(panel).length > 0 || marks.some((m) => surface.contains(m.firstSegment.point))).toBe(true);
      }

      const center = new Vector3(...panel.position);
      const rotation = new Quaternion(...panel.rotation);
      // Read the four corners of the open sockets from the packed sheet.
      // Match the raised tip on each wall in the plane of the closure.
      const depth = (dims.stock + dims.fit) * 10;
      const shoulders = surface.segments
        .map(({ point }) => point)
        .filter(
          ({ y }) =>
            Math.abs(y - surface.bounds.top - depth) < 0.001 || Math.abs(surface.bounds.bottom - y - depth) < 0.001,
        );

      expect(shoulders).toHaveLength(4);
      for (const [index, side] of parts.slice(0, 2).entries()) {
        const tip = boundary(side)
          .segments.map(({ point }) => world(side, point).sub(center).applyQuaternion(rotation.clone().invert()))
          .filter((p) => Math.abs(p.z - dims.stock / 2) < 0.01 && Math.abs(p.x) < surface.bounds.width / 20);
        const notch = shoulders.filter((point) =>
          index === 1 ? point.y < surface.bounds.center.y : point.y > surface.bounds.center.y,
        );
        const edges = notch.map((point) => (point.x - surface.bounds.center.x) / 10).sort((a, b) => a - b);

        expect(tip).toHaveLength(2);
        expect(edges).toHaveLength(2);

        const [left, right] = tip.sort((a, b) => a.x - b.x);

        expect(left.x - edges[0]).toBeCloseTo(dims.fit / 2);
        expect(edges[1] - right.x).toBeCloseTo(dims.fit / 2);
        expect(right.x - left.x - 0.4).toBeGreaterThanOrEqual(2);
      }

      const testContact = (offset: Vector3) => {
        const { x, y, z } = center.clone().add(offset.applyQuaternion(rotation));
        const position: Piece['position'] = [x, y, z];
        const probe = { ...instances[parts.indexOf(panel)], position };
        const group = { id: 'G55', instances: [...instances.slice(0, 2), probe], joints: [], name: panel.name };

        return detectCollisions(collisionInput(group, library));
      };

      // Touching shoulders register as contact only when pushed inwards.
      // This also rejects a floating panel with a plausible-looking pose.
      expect(testContact(new Vector3())).toEqual([]);
      expect(testContact(new Vector3(0, 0, -0.05))).toHaveLength(2);
    }
  });

  test('the inner plies preserve through windows and coaxial bores at both lengths', () => {
    for (const length of [92, 160]) {
      const { boundary, holes, parts, world } = drawing({
        construction: 1,
        length,
        passenger: Number(style === 7),
        style,
      });
      const plies = parts.slice(0, 6);
      const [skin] = plies;
      const apertures = holes(skin).slice(0, -2);
      const bores = holes(skin)
        .slice(-2)
        .map((hole) => world(skin, hole.position));

      expect(apertures.length).toBeGreaterThan(0);
      for (const ply of plies.slice(1)) {
        const openings = holes(ply);

        for (const bore of bores) {
          const distance = openings.slice(-2).map((hole) => {
            const { x, z } = world(ply, hole.position);

            return Math.hypot(x - bore.x, z - bore.z);
          });

          expect(Math.min(...distance)).toBeLessThan(0.001);
        }
      }

      // Seats can rise partway into the glazing. Require a common open
      // sightline through every ply, including the mirrored far skin.
      for (const aperture of apertures) {
        const samples = [aperture.interiorPoint];
        const box = aperture.bounds;

        for (const x of [0.25, 0.5, 0.75]) {
          for (const y of [0.2, 0.5, 0.8]) {
            const sample = box.topLeft.add(new paper.Point(box.width * x, box.height * y));

            if (aperture.contains(sample)) samples.push(sample);
          }
        }

        const visible = samples.some((point) =>
          plies.slice(1).every((ply) => {
            const outer = boundary(ply);
            const local = world(skin, point)
              .sub(new Vector3(...ply.position))
              .applyQuaternion(new Quaternion(...ply.rotation).invert());
            const ray = outer.bounds.center.add(new paper.Point(local.x * 10, -local.y * 10));

            return !outer.contains(ray) || holes(ply).some((hole) => hole.contains(ray));
          }),
        );

        expect(visible).toBe(true);
      }
    }
  });
});

test.each([0, 1])('a narrow sheet translates complete blanks without scaling construction %i', (construction) => {
  const values = { construction, style: 9 };
  const wide = drawing(values);
  const narrow = drawing(values, 148);

  expect(narrow.kit.widthMm).toBeLessThanOrEqual(148);
  expect(narrow.kit.heightMm).toBeGreaterThan(210);
  expect(narrow.parts).toEqual(wide.parts);
  expect(narrow.marks).toHaveLength(wide.marks.length);
  for (const piece of wide.parts) {
    const outline = wide.boundary(piece);
    const packed = narrow.boundary(piece);
    const shift = packed.position.subtract(outline.position);
    const compare = (from: paper.Path, to: paper.Path) => {
      expect(from.position.add(shift).getDistance(to.position)).toBeLessThan(0.001);
      expect(from.length).toBeCloseTo(to.length, 3);
    };

    compare(outline, packed);

    const openings = narrow.holes(piece);

    for (const [j, hole] of wide.holes(piece).entries()) compare(hole, openings[j]);
    for (const [j, mark] of wide.marks.entries()) {
      if (outline.contains(mark.firstSegment.point)) compare(mark, narrow.marks[j]);
    }
  }
});

test('the notch clears a 2 mm finished deck key even when roof lengths round down', () => {
  const { boundary, parts } = drawing({ fit: 0.25, kerf: 0.4, length: 93, stock: 6, style: 4 });
  const deck = boundary(parts.find((p) => p.name === 'Rear deck')!);
  const edge = deck.segments.filter(({ point }) => Math.abs(point.y - deck.bounds.top - 62.5) < 0.001);

  expect(edge).toHaveLength(2);
  expect(edge[0].point.getDistance(edge[1].point) / 10 - 0.256 - 0.4).toBeGreaterThanOrEqual(2);
});

test.each([0, 1])('curved guards clear each moving wheel in construction %i', (construction) => {
  for (const wheel of [24, 30, 31, 38]) {
    const { boundary, parts, world } = drawing({ construction, style: 8, wheel });
    const guards = parts.filter((p) => p.name.startsWith('Fender'));

    expect(guards).toHaveLength(wheel <= 30 ? 4 : 0);
    for (const [i, fender] of guards.entries()) {
      const [x, , z] = parts.find((p) => p.name === 'Wheel ' + (i + 1))!.position;
      const arc = boundary(fender);
      let gap = Infinity;

      for (let k = 0; k < 200; k++) {
        const q = world(fender, arc.getPointAt((arc.length * k) / 200));

        gap = Math.min(gap, Math.hypot(q.x - x, q.z - z) - wheel / 2);
        expect(q.z).toBeGreaterThan(z);
      }
      expect(gap).toBeCloseTo(1.5, 1);
    }
  }
});

test.each([24, 30, 38])('cut spokes retain a continuous hub and rim at diameter %i', (wheel) => {
  const { boundary, holes, parts } = drawing({ axle: 5, kerf: 0.4, rim: 3, style: 3, wheel });

  for (const piece of parts.filter((p) => p.name.startsWith('Wheel'))) {
    const openings = holes(piece),
      hub = openings.pop()!;

    expect(openings).toHaveLength(7);

    const rim = boundary(piece);

    for (const opening of openings) {
      expect(opening.getIntersections(opening)).toHaveLength(0);
      for (const { point } of opening.segments) {
        for (const edge of [rim, hub, ...openings.filter((p) => p !== opening)]) {
          expect(point.getDistance(edge.getNearestPoint(point)) / 10 - 0.4).toBeGreaterThan(1.9);
        }
      }
    }
  }
});
