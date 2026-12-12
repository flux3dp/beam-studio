import { buildParts } from './buildParts';
import { collisionInput } from './kinematics';
import { place } from './project';
import { snapFace } from './snap';
import type { CutLayer, Source } from './types';

const rect = 'M0 0 H100 V60 H0 Z';
const layer = (d = rect, dx = 0, thickness = 3): CutLayer => ({
  color: '#abcdef',
  material: 'wood',
  outlines: [{ d, matrix: [1, 0, 0, 1, dx, 0] }],
  thickness,
});
const source = (canvasId: string, ...layers: CutLayer[]): Source => ({
  canvasId,
  group: false,
  id: 's',
  layers,
  name: 'Cut',
});

it('requires a closed solid on each canvas and ignores a score alongside a valid solid', () => {
  const valid = source('a', layer());
  const score = source('b', layer('M0 0 H100 V60'));

  expect(buildParts([valid], ['a', 'b'])).toEqual([]);
  expect(buildParts([valid, score], ['a', 'b'])).toEqual([]);
  expect(buildParts([valid, score, source('b', layer())], ['a', 'b']).map((p) => p.canvasId)).toEqual(['a', 'b']);
});

it('keeps holes with the parent, avoids hole centres and snaps on the edge thickness', () => {
  const [part] = buildParts([source('a', layer(rect + ' M40 20 H60 V40 H40 Z'))], ['a']);
  const [sheet] = part.sheets;

  expect(sheet.contours).toHaveLength(2);

  const [x, y, z] = snapFace(sheet, [24, 12, 1.5], [0, 0, 1]);

  expect(Math.abs(x) > 10 || Math.abs(y) > 10).toBe(true);
  expect(z).toBe(1.5);
  expect(snapFace(sheet, [50, 14, 1], [1, 0, 0])).toEqual([50, 0, 0]);

  const [solid] = buildParts([source('a', layer())], ['a']);

  expect(snapFace(solid.sheets[0], [34, 22, 1.5], [0, 0, 1])).toEqual([0, 0, 1.5]);
});

it('keeps a group intact in XY, stacks layers in Z, and supplies separately usable children', () => {
  const parts = buildParts([{ ...source('a', layer(), layer(rect, 20, 5)), group: true }], ['a']);
  const [group, a, b] = parts;

  expect(parts).toHaveLength(3);
  expect(group).toMatchObject({ depth: 8, group: true, height: 60, width: 120 });
  expect(group.sheets.map((s) => s.z)).toEqual([-4, -1]);
  expect([a.parentId, b.parentId]).toEqual([group.id, group.id]);

  const instances = [place(group, [0, 0, 4]), place(group, [200, 0, 4])];
  const input = collisionInput({ id: 'lab', instances, joints: [], name: 'lab' }, new Map([[group.id, group]]));

  expect(input.parts).toHaveLength(2);
  expect(input.instances.map((i) => i.matrix[14])).toEqual([0, 3, 0, 3]);
  expect(input.instances[0].id).toBe(input.instances[1].id);
  expect(input.instances[0].id).not.toBe(input.instances[2].id);
});

it('keeps stable keys after a layout translation, with distinct keys for repeated copies and modified outlines', () => {
  const id = (dx: number, d = rect) => buildParts([source('a', layer(d, dx))], ['a'])[0].id;

  expect(id(35)).toBe(id(0));
  expect(id(0, 'M0 0 H80 V60 H0 Z')).not.toBe(id(0));

  const [first, second] = buildParts([source('a', layer()), source('a', layer())], ['a']);

  expect(first.id).not.toBe(second.id);
});

it('keeps a panel and its aperture identical when packed across the 512 mm boundary', () => {
  const panel = (dx: number) => {
    const board = source('a', layer('M0 0H100V180H0Z M3 3H97V177H3Z', dx));

    board.kit = { id: 'template/forest', name: 'Forest', pose: { position: [0, 0, 0], rotation: [0, 0, 0, 1] } };

    return buildParts([board], ['a'])[0];
  };

  const packed = panel(441.96);

  expect(packed.width).toBe(100);
  expect(packed.sheets[0].positions).toEqual(panel(3).sheets[0].positions);
});
