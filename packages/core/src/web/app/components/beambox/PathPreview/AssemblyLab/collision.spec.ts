import { Euler, ExtrudeGeometry, Matrix4, Path, Shape, Vector2, Vector3 } from 'three';

import { buildParts } from './buildParts';
import { type CollisionInput, detectCollisions } from './collision';
import { checkCollisionSize } from './collisionLimits';
import { collisionInput } from './kinematics';
import type { Assembly, CutLayer, Vec3 } from './types';

const rectangle = (w: number, h = w) => [
  new Vector2(-w / 2, -h / 2),
  new Vector2(w / 2, -h / 2),
  new Vector2(w / 2, h / 2),
  new Vector2(-w / 2, h / 2),
];

const sheet = (id: string, shape: Shape | Shape[]) => {
  const mesh = new ExtrudeGeometry(shape, { bevelEnabled: false, depth: 1, steps: 1 });
  const positions = mesh.getAttribute('position').array as Float32Array;

  mesh.dispose();

  return { id, positions };
};

const ring = new Shape(rectangle(10));

ring.holes.push(new Path(rectangle(6)));

const parts = [
  sheet('small', new Shape(rectangle(2))),
  sheet('large', new Shape(rectangle(10))),
  sheet('frame', ring),
  sheet('rod', new Shape(rectangle(8, 1))),
];

const instance = (id: string, partId: string, center: Vec3 = [0, 0, 0], depth = 1, angles: Vec3 = [0, 0, 0]) => {
  const matrix = new Matrix4()
    .makeRotationFromEuler(new Euler(...angles))
    .scale(new Vector3(1, 1, depth))
    .setPosition(...center)
    .multiply(new Matrix4().makeTranslation(0, 0, -0.5));

  return { id, matrix: matrix.elements, partId };
};

const pairs = (...instances: CollisionInput['instances']) => detectCollisions({ instances, parts });

test('separated sheets, face, edge and point contact are clear, penetration and containment are not', () => {
  const a = instance('a', 'small');

  expect(pairs()).toEqual([]);
  expect(pairs(a)).toEqual([]);
  expect(pairs(a, instance('b', 'small', [2, 0, 0]))).toEqual([]);
  expect(pairs(a, instance('b', 'small', [2, 2, 0]))).toEqual([]);
  expect(pairs(a, instance('b', 'small', [2, 2, 1]))).toEqual([]);
  expect(pairs(a, instance('b', 'small', [0, 0, 1]))).toEqual([]);
  expect(pairs(a, instance('b', 'small', [0, 0, 1.2]))).toEqual([]);
  expect(pairs(a, instance('b', 'small', [0, 0, 0.999]))).toEqual([['a', 'b']]);
  expect(pairs(a, instance('b', 'large', [0, 0, 0], 9))).toEqual([['a', 'b']]);
});

test('a post passes through the opening and may touch its inside face, but a small overlap is detected', () => {
  const frame = instance('frame', 'frame', [0, 0, 0], 3);
  const post = (x: number) => instance('post', 'small', [x, 0, 0], 10);

  expect(pairs(frame, post(0))).toEqual([]);
  expect(pairs(frame, post(2))).toEqual([]);
  expect(pairs(frame, post(2.001))).toEqual([['frame', 'post']]);
});

test('a 90 degree rotation can turn a rod through a hole without filling the hole', () => {
  const frame = instance('frame', 'frame');
  const rod = instance('rod', 'rod');
  const upright = instance('rod', 'rod', [0, 0, 0], 1, [0, Math.PI / 2, 0]);

  expect(pairs(frame, rod)).toEqual([['frame', 'rod']]);
  expect(pairs(frame, upright)).toEqual([]);
});

test('a common arbitrary rotation and large translation preserve contact, holes and penetration', () => {
  const pose = new Matrix4().makeRotationFromEuler(new Euler(-0.77, 1.11, 0.43)).setPosition(2300, -920, 13);
  const transform = (item: ReturnType<typeof instance>) => ({
    ...item,
    matrix: new Matrix4().fromArray(item.matrix).premultiply(pose).elements,
  });
  const frame = transform(instance('a', 'frame', [0, 0, 0], 3));
  const post = (x: number, z: number) => transform(instance('b', 'small', [x, 0, z], 1));

  expect(pairs(frame, post(0, 0))).toEqual([]);
  expect(pairs(frame, post(3, 2))).toEqual([]);
  expect(pairs(frame, post(2, 0))).toEqual([]);
  expect(pairs(frame, post(3, 1.999))).toEqual([['a', 'b']]);
});

test('skew rods whose projections overlap on all face normals can separate along an edge cross-product', () => {
  const a = instance('left', 'rod');
  const b = (z: number) => instance('right', 'rod', [0, 0, z], 1, [0.6, 0.7, 0.4]);

  expect(pairs(a, b(2))).toEqual([]);
  expect(pairs(a, b(1))).toEqual([['left', 'right']]);
});

test('diagonal contact between nonrectangular solids is not a collision even with coincident box bounds', () => {
  const triangle = sheet('triangle', new Shape(rectangle(2).slice(0, 3)));
  const testTriangle = (x: number) =>
    detectCollisions({
      instances: [instance('x', 'triangle'), instance('y', 'triangle', [x, 0, 0], 1, [0, 0, Math.PI])],
      parts: [triangle],
    });

  expect(testTriangle(0)).toEqual([]);
  expect(testTriangle(0.001)).toEqual([['x', 'y']]);
});

test('a single sheet may contain disconnected islands, leaving empty space between them', () => {
  const islands = sheet(
    'islands',
    [-4, 4].map((x) => new Shape(rectangle(2).map((p) => p.add(new Vector2(x, 0))))),
  );

  expect(
    detectCollisions({
      instances: [instance('x', 'islands'), instance('y', 'small')],
      parts: [...parts, islands],
    }),
  ).toEqual([]);
});

test('compounds skip internal contacts, aggregate multiple hits, and report stable IDs independently of input order', () => {
  const items = [
    instance('z', 'small'),
    instance('a', 'small'),
    instance('z', 'large'),
    instance('a', 'large'),
    instance('b', 'frame'),
  ];
  const conflicts = [
    ['a', 'b'],
    ['a', 'z'],
    ['b', 'z'],
  ];

  expect(pairs(items[0], items[2])).toEqual([]);
  expect(pairs(...items)).toEqual(conflicts);
  expect(pairs(...items.reverse())).toEqual(conflicts);
});

test('actual assembled sheets keep their layer offsets, including a solid cap directly over a hole', () => {
  const layer = (thickness: number, ...paths: string[]): CutLayer => ({
    color: '#000',
    material: 'wood',
    outlines: paths.map((d) => ({ d, matrix: [1, 0, 0, 1, 0, 0] })),
    thickness,
  });
  const outer = 'M0 0h10v10h-10Z';
  const built = buildParts(
    [
      {
        canvasId: 'one',
        group: true,
        id: 'stack',
        layers: [layer(2, outer, 'M2 2h6v6h-6Z'), layer(3, outer)],
        name: 'Stack',
      },
      { canvasId: 'two', group: false, id: 'insert', layers: [layer(1, 'M0 0h2v2h-2Z')], name: 'Insert' },
    ],
    ['one', 'two'],
  );
  const library = new Map(built.map((part) => [part.id, part]));
  const frame = built.find((part) => part.group)!;
  const insert = built.find((part) => part.canvasId === 'two')!;
  const assembly: Assembly = {
    id: 'test',
    instances: [
      { anchors: [], id: 'a', partId: frame.id, position: [0, 0, 0], rotation: [0, 0, 0, 1] },
      { anchors: [], id: 'b', partId: insert.id, position: [0, 0, -1], rotation: [0, 0, 0, 1] },
    ],
    joints: [],
    name: 'Stack',
  };

  // The solid upper sheet starts at -0.5 mm. Initially the insert just touches it.
  expect(detectCollisions(collisionInput(assembly, library))).toEqual([]);
  assembly.instances[1].position[2] += 0.001;
  expect(detectCollisions(collisionInput(assembly, library))).toEqual([['a', 'b']]);
});

test('missing sheets, invalid caps and collapsed transforms fail instead of declaring a clear assembly', () => {
  expect(() => pairs(instance('x', 'unknown'))).toThrow('Missing');
  expect(() => pairs(instance('x', 'small', [0, 0, 0], 0))).toThrow('affine');
  expect(() => pairs(instance('x', 'small', [Number.NaN, 0, 0]))).toThrow('transform');
  expect(() => detectCollisions({ instances: [], parts: [parts[0], parts[0]] })).toThrow('duplicate');
  expect(() => detectCollisions({ instances: [], parts: [{ id: 'empty', positions: new Float32Array(9) }] })).toThrow(
    'caps',
  );
});

test('counts and source size are bounded before allocating any per-instance mesh', () => {
  expect(() => checkCollisionSize({ instances: [], parts: Array(513).fill(parts[0]) })).toThrow(RangeError);
  expect(() => checkCollisionSize({ instances: Array(1025).fill(instance('x', 'small')), parts })).toThrow(RangeError);

  const big = { id: 'large', positions: new Float32Array(9 * 4000) };

  expect(() => checkCollisionSize({ instances: [], parts: Array(512).fill(big) })).toThrow('64 MiB');
});

test('tree creation is lazy for separated instances and fails before exceeding the candidate prism budget', () => {
  const positions = new Float32Array(9 * 200_001);

  for (let i = 0; i < positions.length; i += 9) {
    positions.set([0, 0, 1, 1, 0, 1, 1, 1, 1], i);
  }

  const many = { id: 'many', positions };
  const run = (x: number) =>
    detectCollisions({
      instances: [instance('a', 'many'), instance('b', 'small', [x, 0, 0])],
      parts: [many, parts[0]],
    });

  expect(run(4)).toEqual([]);
  expect(() => run(0)).toThrow('candidate prisms');
});

test('an over-budget collision list cannot be mistaken for a partial list of safe parts', () => {
  const all = Array.from({ length: 142 }, (_, i) => instance(String(i), 'small'));

  expect(() => pairs(...all)).toThrow('conflicting pairs');
});
