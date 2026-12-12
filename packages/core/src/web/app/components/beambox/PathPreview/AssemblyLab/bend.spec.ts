import { buildParts } from './buildParts';
import { detectCollisions } from './collision';
import { collisionInput } from './kinematics';
import type { Assembly, Source } from './types';

const cover: Source = {
  canvasId: 'a',
  group: false,
  id: 'cover',
  kit: {
    bend: { angle: Math.PI, axis: 'x', end: 10, radius: 6, start: -10 },
    id: 'template/wrap',
    name: 'wrap',
    pose: { position: [0, 0, 0], rotation: [0, 0, 0, 1] },
  },
  layers: [
    {
      color: '#fffaaa',
      material: 'wood',
      outlines: [{ d: 'M 0 0 H 40 V 24 H 0 Z', matrix: [1, 0, 0, 1, 0, 0] }],
      thickness: 2,
    },
  ],
  name: 'Cover',
};

it('curves a single panel into a continuous arch, keeps the center open and checks both legs', () => {
  const sources: Source[] = [
    cover,
    {
      ...cover,
      id: 'block',
      kit: undefined,
      layers: [{ ...cover.layers[0], outlines: [{ d: 'M0 0 H2 V2 H0 Z', matrix: [1, 0, 0, 1, 0, 0] }] }],
    },
  ];
  const parts = buildParts(sources, ['a']);
  const [part] = parts;
  const library = new Map(parts.map((p) => [p.id, p]));
  const scene: Assembly = {
    id: 'lab',
    instances: parts.map((p) => ({ anchors: [], id: p.id, partId: p.id, position: [0, 0, 0], rotation: [0, 0, 0, 1] })),
    joints: [],
    name: 'lab',
  };

  expect(part.width).toBeCloseTo(17);
  expect(part.depth).toBeCloseTo(14);
  expect(part.sheets[0].bent?.length).toBeGreaterThan(30);
  expect(detectCollisions(collisionInput(scene, library))).toEqual([]);
  for (const z of [6, -6]) {
    scene.instances[1].position = [-4, 0, z];
    expect(detectCollisions(collisionInput(scene, library))).toHaveLength(1);
  }
});

it('leaves ordinary generator cuts flat', () => {
  const [part] = buildParts([{ ...cover, kit: { ...cover.kit!, id: 'a/recipe/flat' } }], ['a']);

  expect(part.sheets[0].bent).toBeUndefined();
  expect(part.width).toBe(40);
});
