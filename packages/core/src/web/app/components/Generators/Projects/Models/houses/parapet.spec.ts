import paper from 'paper';
import { Quaternion, Vector3 } from 'three';

import { detectCollisions } from '../../../../beambox/PathPreview/AssemblyLab/collision';
import { collisionInput } from '../../../../beambox/PathPreview/AssemblyLab/kinematics';
import { previewParts } from '../../assemblyPreview';

import { build } from './build';
import { roof } from './catalog';
import { parapet, parapetHeight } from './parapet';

jest.mock('../../../../beambox/PathPreview/AssemblyLab/view', () => ({ createView: jest.fn() }));

beforeAll(() => paper.setup(document.createElement('canvas')));
beforeEach(() => jest.clearAllMocks());

test.each([
  { depth: 36, eave: 2.5, fit: 0.3, height: 24, stock: 4, storeys: 3, width: 44 },
  { depth: 36, eave: 2.5, fit: -0.2, height: 24, stock: 4, storeys: 3, width: 44 },
  { depth: 46.1, eave: 3.3, fit: 0, height: 32.7, stock: 2.7, storeys: 3, width: 54.3 },
  { depth: 100, eave: 10, fit: 0, height: 64, stock: 1.5, storeys: 1, width: 120 },
  { depth: 44, eave: 5, fit: 0, height: 24, stock: 3, storeys: 2, width: 84 },
])('keys the modern entrance parapet to the roof at %o', (dims) => {
  const values = { ...dims, lighting: 0, style: 3 };
  const { fit, height, stock, storeys } = values;
  const kit = build({ lines: [], outline: jest.fn(), values })!;
  const cuts = kit.cut.map((pathData) => new paper.Path({ insert: false, pathData }));
  const pieces = kit.parts!;
  const slab = pieces.find((piece) => piece.name === 'Roof')!;
  const rails = pieces.filter(({ name }) => name.endsWith(' parapet'));
  const holes = slab.cuts.slice(0, -1).map((index) => cuts[index]);
  const outer = cuts[slab.cuts.at(-1)!];

  expect(rails).toHaveLength(3);
  expect(holes).toHaveLength(7);
  for (const [i, hole] of holes.entries()) {
    for (const other of [...holes.slice(i + 1), outer]) {
      for (const { point } of hole.segments) {
        expect(other.getNearestPoint(point).getDistance(point)).toBeGreaterThan(20);
      }
    }
  }

  for (const rail of rails) {
    const panel = cuts[rail.cuts.at(-1)!];
    const toe = panel.segments.filter(({ point }) => Math.abs(point.y - panel.bounds.bottom) < 0.001);

    expect(toe).toHaveLength(2);

    const dx = ((toe[0].point.x + toe[1].point.x) / 2 - panel.bounds.center.x) / 10;
    const foot = new Vector3(dx, (stock - panel.bounds.height / 10) / 2, 0)
      .applyQuaternion(new Quaternion(...rail.rotation))
      .add(new Vector3(...rail.position));
    const slot = holes.find(({ bounds }) => {
      const d = bounds.center.subtract(outer.bounds.center).divide(10);

      return Math.abs(d.x + slab.position[0] - foot.x) < 0.001 && Math.abs(slab.position[1] - d.y - foot.y) < 0.001;
    })!;

    expect(slot.bounds.area / 100).toBeCloseTo((stock + fit) * (6 + fit));
    expect(foot.z).toBeCloseTo(slab.position[2]);
    expect(rail.position[2] + panel.bounds.height / 20).toBeCloseTo(
      (height + stock) * storeys + stock + parapetHeight(values) + (rail.name.startsWith('Right') ? 0 : stock),
    );
  }

  const preview = previewParts(kit);
  const library = new Map(preview.map((p) => [p.id, p]));
  const instances = preview.map((p) => ({ ...p.kit!.pose, anchors: [], id: p.id, partId: p.id }));
  const collisions = detectCollisions(collisionInput({ id: 'G56', instances, joints: [], name: 'G56' }, library));

  if (fit >= 0) {
    expect(collisions).toEqual([]);
  } else {
    for (const rail of rails) {
      const id = pieces.indexOf(rail) + '/0';

      const expected = [[pieces.indexOf(slab) + '/0', id]];

      if (!rail.name.startsWith('Right')) {
        expected.push([id, pieces.findIndex((p) => p.name === 'Penthouse cap') + '/0']);
      }

      expect(collisions.filter((pair) => pair.includes(id))).toEqual(expected);
    }
  }
});

test('leaves pitched roofs intact', () => {
  const v = { depth: 44, height: 24, storeys: 2, style: 5, width: 84 };
  const { topDepth, topWidth } = roof(v);

  expect(parapet(v, topWidth, topDepth)).toEqual({ pieces: [], slots: [] });
  expect(parapetHeight(v)).toBe(0);
});
