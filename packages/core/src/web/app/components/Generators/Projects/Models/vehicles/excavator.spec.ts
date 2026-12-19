import paper from 'paper';
import { Quaternion, Vector3 } from 'three';

import { detectCollisions } from '../../../../beambox/PathPreview/AssemblyLab/collision';
import { collisionInput } from '../../../../beambox/PathPreview/AssemblyLab/kinematics';
import { previewParts } from '../../assemblyPreview';
import type { Values } from '../../types';

import { build } from './build';
import { project } from './catalog';

jest.mock('../../../../beambox/PathPreview/AssemblyLab/view', () => ({ createView: jest.fn() }));

const defaults = Object.fromEntries(project.fields.map(({ initial, key }) => [key, initial]));
const create = (patch: Values) =>
  build({ lines: [], outline: jest.fn(), values: { ...defaults, ...patch, style: 6 } })!;
const path = (pathData: string) => new paper.Path({ insert: false, pathData });

beforeAll(() => paper.setup(document.createElement('canvas')));
beforeEach(() => jest.clearAllMocks());

describe.each([0, 1])('Excavator construction %i', (construction) => {
  test('fits the compact bed and poses without altering the cutting sheet', () => {
    const kit = create({ construction });
    const raised = create({ boom: 45, bucket: 20, construction });

    expect(kit.widthMm).toBeLessThanOrEqual(300);
    expect(kit.heightMm).toBeLessThanOrEqual(210);
    expect(kit.parts).toHaveLength(construction ? 19 : 20);
    expect(kit.parts!.flatMap(({ cuts }) => cuts).sort((a, b) => a - b)).toEqual(kit.cut.map((_, i) => i));
    expect(raised.cut).toEqual(kit.cut);
    expect(raised.engrave).toEqual(kit.engrave);
    expect(raised.parts!.find((p) => p.name === 'Bucket blade')!.position[2]).toBeGreaterThan(
      kit.parts!.find((p) => p.name === 'Bucket blade')!.position[2],
    );
  });

  test.each([
    { axle: 5, fit: 0.25, inset: 24, kerf: 0.4, length: 92, play: 0.8, stock: 6, wheel: 38, width: 34 },
    { axle: 2, fit: 0, inset: 18, kerf: 0, length: 160, play: 0.2, stock: 2, wheel: 24, width: 64 },
    { axle: 3, fit: 0.1, inset: 22, kerf: 0.15, length: 110, play: 0.4, stock: 3.1, wheel: 30, width: 38 },
  ])('keeps every hole, tab and engraving on its own blank at %o', (patch) => {
    const kit = create({ ...patch, construction });
    const cuts = kit.cut.map(path);

    for (const [i, p] of cuts.entries()) {
      expect(p.closed).toBe(true);
      expect(p.getIntersections(p).map((hit) => [i, hit.point, p.pathData])).toEqual([]);
      expect(cuts.slice(i + 1).some((q) => p.intersects(q))).toBe(false);
    }
    for (const mark of kit.engrave.map(path)) {
      expect(cuts.filter((p) => p.intersects(mark)).map((p) => [mark.pathData, p.pathData])).toEqual([]);
      expect(cuts.filter((p) => p.contains(mark.bounds.center))).toHaveLength(1);
    }
    for (const part of kit.parts!) {
      const outer = cuts[part.cuts.at(-1)!];

      for (const index of part.cuts.slice(0, -1)) {
        expect(outer.contains(cuts[index].bounds.center)).toBe(true);
      }
    }
  });

  test.each([
    [0, -20],
    [0, 20],
    [20, 0],
    [45, -20],
    [45, 20],
  ])('keeps pins coaxial and the scoop clear at lift %i and tilt %i', (boom, bucket) => {
    for (const stock of [2, 6]) {
      const kit = create({ boom, bucket, construction, stock, wheel: stock === 2 ? 24 : 38 });
      const cuts = kit.cut.map(path);
      const world = (name: string, index: number, fixed: 'slot' | boolean) => {
        const p = kit.parts!.find((piece) => piece.name === name)!;
        const hole = cuts[p.cuts[index]].bounds;
        const d = hole.center.subtract(cuts[p.cuts.at(-1)!].bounds.center).divide(10);

        if (fixed === 'slot') {
          expect(hole.width / 10).toBeCloseTo(10.1);
          expect(hole.height / 10).toBeCloseTo(stock + 0.1);
        } else {
          expect(hole.width / 10 + defaults.kerf).toBeCloseTo(defaults.axle + (fixed ? 0 : defaults.play));
        }

        return new Vector3(d.x, -d.y, 0).applyQuaternion(new Quaternion(...p.rotation)).add(new Vector3(...p.position));
      };
      const shoulder = world(construction ? 'Body 1' : 'Body left', 2, false);

      const blade = kit.parts!.find((piece) => piece.name === 'Bucket blade')!;
      const span = cuts[blade.cuts[0]].bounds.width / 10;

      for (const side of ['left', 'right']) {
        const arm = world(`Boom ${side}`, 0, true);
        const wrist = world(`Boom ${side}`, 1, false);
        const cheek = world(`Bucket ${side}`, 0, true);

        const slot = world(`Bucket ${side}`, 1, 'slot');

        expect(slot.x).toBeCloseTo(blade.position[0]);
        expect(slot.z).toBeCloseTo(blade.position[2]);
        expect(Math.abs(slot.y) + stock / 2).toBeCloseTo(span / 2);
        expect(arm.x).toBeCloseTo(shoulder.x);
        expect(arm.z).toBeCloseTo(shoulder.z);
        expect(Math.abs(arm.y) - Math.abs(shoulder.y) - stock).toBeCloseTo(0.5);
        expect(wrist.x).toBeCloseTo(cheek.x);
        expect(wrist.z).toBeCloseTo(cheek.z);
        expect(Math.abs(wrist.y - cheek.y) - stock).toBeCloseTo(0.5);
      }
      for (const p of kit.parts!.filter(({ name }) => name.startsWith('Bucket'))) {
        const outer = cuts[p.cuts.at(-1)!];

        for (const { point } of outer.segments) {
          const d = point.subtract(outer.bounds.center).divide(10);
          const z = new Vector3(d.x, -d.y, 0).applyQuaternion(new Quaternion(...p.rotation)).z;

          expect(z + p.position[2]).toBeGreaterThan(3);
        }
      }
      for (const spread of [false, true]) {
        const pieces = previewParts(kit, spread);
        const library = new Map(pieces.map((p) => [p.id, p]));
        const instances = pieces.map((p) => ({ ...p.kit!.pose, anchors: [], id: p.id, partId: p.id }));

        expect(detectCollisions(collisionInput({ id: 'G55', instances, joints: [], name: 'G55' }, library))).toEqual(
          [],
        );
      }
    }
  });
});

test.each([
  { fit: 0, length: 92, stock: 6, width: 34 },
  { fit: 0.25, length: 160, stock: 2, width: 64 },
  { fit: 0.15, length: 105, stock: 3.1, width: 41 },
])('the headrest, feet and cab sightlines match the chassis at %o', (dims) => {
  const { fit, stock } = dims;
  const shell = create({ ...dims, construction: 0 });
  const cuts = shell.cut.map(path);
  const seat = shell.parts!.find((p) => p.name === 'Seat back')!;
  const floor = shell.parts!.find((p) => p.name === 'Floor')!;
  const backrest = cuts[seat.cuts[0]];
  const deck = cuts[floor.cuts.at(-1)!];
  const tips = backrest.segments
    .map(({ point }) => point)
    .filter((p) => Math.abs(p.y - backrest.bounds.bottom) < 0.001)
    .sort((a, b) => a.x - b.x);

  expect(tips).toHaveLength(4);
  expect(floor.cuts).toHaveLength(3);
  expect(seat.position[2] - backrest.bounds.height / 20).toBeCloseTo(floor.position[2] - stock / 2);
  for (const [i, slot] of floor.cuts
    .slice(0, 2)
    .map((index) => cuts[index])
    .entries()) {
    const offset = slot.bounds.center.subtract(deck.bounds.center).divide(10);
    const start = tips[i * 2].x;
    const end = tips[i * 2 + 1].x;

    expect(end - start).toBeCloseTo(40);
    expect(slot.bounds.width / 10).toBeCloseTo(stock + fit);
    expect(slot.bounds.height / 10).toBeCloseTo(4 + fit);
    expect(offset.x).toBeCloseTo(seat.position[0]);
    expect((start + end) / 20 - backrest.bounds.center.x / 10).toBeCloseTo(offset.y);
  }

  const stack = create({ ...dims, construction: 1 });
  const seatX = seat.position[0];

  for (const ply of stack.parts!.slice(1, 5)) {
    const blank = path(stack.cut[ply.cuts.at(-1)!]);
    const x = blank.bounds.center.x + (ply.position[1] < 0 ? 1 : -1) * seatX * 10;
    const y = blank.bounds.top;

    expect(blank.contains(new paper.Point(x, y + 180))).toBe(true);
    expect(blank.contains(new paper.Point(x, y + 90))).toBe(false);
  }
});

test('the full 1° pose sweep clears the tires and ground, allowing for pin play', () => {
  // Both families share the same side projection. Work relative to the
  // shoulder: the nearest wheel centre and lowest sill bound every length.
  const config = {
    axle: 5,
    boom: 0,
    bucket: 0,
    construction: 0,
    inset: 18,
    kerf: 0.4,
    length: 92,
    play: 0.8,
    stock: 6,
    wheel: 24,
  };
  const kit = create(config);
  const cuts = kit.cut.map(path);
  const profile = (name: string) => {
    const part = kit.parts!.find((p) => p.name === name)!;
    const hole = cuts[part.cuts[0]].position;
    const outline = cuts[part.cuts.at(-1)!];

    // Sample all straight edges and curves. Every location on the perimeter
    // is at most 0.1 mm from one of these samples along the path.
    const n = Math.ceil(outline.length / 2);

    return Array.from({ length: n }, (_, i) =>
      outline
        .getPointAt((outline.length * i) / n)
        .subtract(hole)
        .divide(10),
    );
  };
  const cheek = profile('Bucket left');
  const arm = profile('Boom left');
  const boomPart = kit.parts!.find((p) => p.name === 'Boom left')!;
  const pin = cuts[boomPart.cuts[0]].position;
  const wrist = cuts[boomPart.cuts[1]].position.subtract(pin).divide(10);
  const delta = pin.subtract(cuts[boomPart.cuts.at(-1)!].position).divide(10);
  const axleX = config.length / 2 - config.inset - boomPart.position[0] - delta.x;
  const axleY = boomPart.position[2] - delta.y - config.wheel / 2;
  const ground = axleY + (config.wheel - config.kerf) / 2;
  const maxRadius = 38 / 2;
  // Maximum radial float at the chassis bearing, shoulder and wrist.
  const allowance = (3 * config.play) / 2 + 0.1;
  const origin = new paper.Point(0, 0);
  const poses = Array.from({ length: 41 }, (_, i) => cheek.map((p) => p.rotate(20 - i, origin)));
  let floorGap = Infinity;
  let tireGap = Infinity;
  const check = (x: number, y: number) => {
    // Axles across all body lengths and insets lie on this half-line.
    const dx = Math.max(0, x - axleX);

    floorGap = Math.min(floorGap, ground - y);
    tireGap = Math.min(tireGap, Math.hypot(dx, axleY - y) - maxRadius);
  };

  for (let lift = 0; lift <= 45; lift++) {
    const pivot = wrist.rotate(-lift, origin);

    for (const point of arm) {
      const p = point.rotate(-lift, origin);

      check(p.x, p.y);
    }
    for (const pose of poses) {
      for (const p of pose) check(p.x + pivot.x, p.y + pivot.y);
    }
  }
  expect(floorGap - allowance).toBeGreaterThan(2);
  expect(tireGap - allowance).toBeGreaterThan(0.5);
});

test('the thickest transverse blade clears the arm throughout the relative swing', () => {
  const kit = create({ boom: 0, bucket: 0, stock: 6 });
  const arm = kit.parts!.find((p) => p.name === 'Boom left')!;
  const wrist = path(kit.cut[arm.cuts[1]]).position;
  const edge = path(kit.cut[arm.cuts.at(-1)!]);

  // The blade extends 2 mm past each end of the tab. Expand by the
  // maximum wrist float (0.4 mm) before sweeping in the arm's frame.
  const plate = new paper.Path.Rectangle({
    insert: false,
    point: wrist.add(new paper.Point(-114, 116)),
    size: [148, 68],
  });

  for (let angle = -20; angle <= 65; angle++) {
    const outline = plate.clone({ insert: false });

    outline.rotate(angle, wrist);
    expect(edge.intersects(outline)).toBe(false);
    expect(edge.contains(outline.position)).toBe(false);
  }
});
