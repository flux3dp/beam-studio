import paper from 'paper';
import { Quaternion, Vector3 } from 'three';

import { detectCollisions } from '../../../../beambox/PathPreview/AssemblyLab/collision';
import { collisionInput } from '../../../../beambox/PathPreview/AssemblyLab/kinematics';
import { previewParts } from '../../assemblyPreview';

import { build } from './build';
import { project } from './catalog';

jest.mock('../../../../beambox/PathPreview/AssemblyLab/view', () => ({ createView: jest.fn() }));

beforeAll(() => paper.setup(document.createElement('canvas')));
beforeEach(() => jest.clearAllMocks());

const defaults = Object.fromEntries(project.fields.map(({ initial, key }) => [key, initial]));
const extremes = [
  { fit: 0.25, kerf: 0.4, length: 92, stock: 6, width: 34 },
  { fit: 0, kerf: 0, length: 160, stock: 2, width: 64 },
  { fit: 0, kerf: 0.25, length: 107, stock: 3.7, width: 43 },
];

test.each([0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11])('accessories seat on solid stock on body %i', (style) => {
  for (const dims of extremes) {
    const { fit, kerf, stock } = dims;
    const values = { ...defaults, ...dims, axle: 5, construction: 0, inset: 24, play: 0.8, style, wheel: 38 };
    const kit = build({ lines: [], outline: jest.fn(), values })!;
    const cuts = kit.cut.map((pathData) => new paper.Path({ insert: false, pathData }));
    const sockets: Vector3[] = [];
    const feet: Vector3[] = [];

    for (const p of kit.parts!) {
      const outer = cuts[p.cuts.at(-1)!];
      const world = (point: paper.Point) => {
        const d = point.subtract(outer.bounds.center).divide(10);

        return new Vector3(d.x, -d.y, 0).applyQuaternion(new Quaternion(...p.rotation)).add(new Vector3(...p.position));
      };

      if (['Cab roof', 'Floor', 'Roof'].includes(p.name)) {
        for (const i of p.cuts.slice(0, -1)) {
          const slot = cuts[i];

          sockets.push(world(slot.bounds.center));
          expect(slot.bounds.area / 100).toBeCloseTo((stock + fit) * (4 + fit));
          for (const { point } of slot.segments) {
            expect(outer.getNearestPoint(point).getDistance(point) / 10 - kerf).toBeGreaterThan(1.95);
          }
        }
      } else if (!/^(Body|Tail|Grille|Wheel|Spacer)/.test(p.name)) {
        const corners = outer.segments
          .map(({ point }) => point)
          .filter((point) => Math.abs(point.y - outer.bounds.bottom) < 0.001)
          .sort((a, b) => a.x - b.x);

        expect(corners).toHaveLength(4);
        for (const i of [0, 2]) {
          expect(corners[i + 1].x - corners[i].x).toBeCloseTo(40);
          feet.push(world(new paper.Point(corners[i].x + 20, corners[i].y - stock * 5)));
        }
        for (const index of p.cuts.slice(0, -1)) {
          const hole = cuts[index];

          for (const { point } of hole.segments) {
            expect(outer.getNearestPoint(point).getDistance(point) / 10 - kerf).toBeGreaterThan(1.95);
          }
        }
      }
    }
    for (const pathData of kit.engrave) {
      const mark = new paper.Path({ insert: false, pathData });
      const nearby = cuts.filter((cut) => cut.bounds.intersects(mark.bounds));

      expect(nearby.some((cut) => cut.intersects(mark))).toBe(false);
      expect(nearby.filter((cut) => cut.contains(mark.firstSegment.point))).toHaveLength(1);
    }
    expect(feet).toHaveLength(sockets.length);
    for (const center of sockets) expect(feet.filter((f) => f.distanceTo(center) < 0.001)).toHaveLength(1);
    for (const spread of [false, true]) {
      const parts = previewParts(kit, spread);
      const library = new Map(parts.map((p) => [p.id, p]));
      const instances = parts.map((p) => ({ ...p.kit!.pose, anchors: [], id: p.id, partId: p.id }));

      expect(detectCollisions(collisionInput({ id: 'G55', instances, joints: [], name: 'G55' }, library))).toEqual([]);
    }
  }
});
