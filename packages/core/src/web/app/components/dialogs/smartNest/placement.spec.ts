import type { NestJob, NestResult, Placement } from './placement';
import { inspectPlacement } from './placement';

const rectangle = (w: number, h: number) => [
  { x: 0, y: 0 },
  { x: w, y: 0 },
  { x: w, y: h },
  { x: 0, y: h },
];
const job: NestJob = {
  boundary: { maxX: 4000, maxY: 3750, minX: 0, minY: 0 },
  parts: ['a', 'b'].map((label) => ({ label, points: rectangle(1500, 1150) })),
  rotations: 1,
  spacing: 20,
};
const a = { id: 0, rotation: 0, x: 20, y: 20 };
const b = { id: 1, rotation: 0, x: 20, y: 1190 };
const sheet = (...moves: Placement[]): NestResult => ({ paths: [], placements: [moves] });

describe('Smart Nest placement', () => {
  test.each<[string, NestResult]>([
    ['missing', sheet(a)],
    ['duplicate', sheet(a, a)],
    ['foreign', sheet(a, { ...b, id: 2 })],
    ['leftover', { ...sheet(a, b), paths: [{ id: 0 }] }],
    ['non-finite', sheet(a, { ...b, x: Number.NaN })],
    ['out of bounds', sheet(a, { ...b, x: 2600 })],
    ['edge spacing', sheet({ ...a, x: 19.9 }, b)],
    ['1.99 mm spacing', sheet(a, { ...b, y: 1189.9 })],
    ['rotation disabled', sheet(a, { ...b, rotation: 90, x: 1170 })],
    ['empty extra sheet', { paths: [], placements: [[a, b], []] }],
  ])('rejects %s', (_, result) => {
    expect(inspectPlacement(job, result)).toEqual({ type: 'invalid' });
  });

  test('checks the allowed orientations before calling a part too large', () => {
    const parts = [job.parts[0], { label: 'wide', points: rectangle(100, 3800) }];
    const result = { paths: [{ id: 1 }], placements: [[a]] };

    expect(inspectPlacement({ ...job, parts }, result)).toMatchObject({ oversized: [{ label: 'wide' }], unplaced: [] });
    expect(inspectPlacement({ ...job, parts, rotations: 4 }, result)).toMatchObject({
      oversized: [],
      unplaced: [{ label: 'wide' }],
    });
  });

  test('rotation is around the origin and only in quarter turns', () => {
    const rotate: NestJob = { ...job, rotations: 4 };

    expect(inspectPlacement(rotate, sheet(a, { ...b, rotation: 90, x: 1170 })).type).toBe('ready');
    expect(inspectPlacement(rotate, sheet(a, { ...b, rotation: 45, x: 1170 })).type).toBe('invalid');
  });

  test('allows shared edges at zero spacing but rejects overlap, crossing and containment', () => {
    const zero: NestJob = { ...job, rotations: 4, spacing: 0 };

    expect(inspectPlacement(zero, sheet(a, { ...b, y: 1170 })).type).toBe('ready');
    expect(inspectPlacement(zero, sheet(a, { ...b, y: 20 })).type).toBe('invalid');
    expect(inspectPlacement(zero, sheet(a, { ...b, y: 1169 })).type).toBe('invalid');
    expect(inspectPlacement(zero, sheet(a, { ...b, rotation: 90, x: 1170, y: 20 })).type).toBe('invalid');

    const parts = [job.parts[0], { label: 'inside', points: rectangle(100, 100) }];

    expect(inspectPlacement({ ...zero, parts }, sheet(a, { ...b, x: 50, y: 50 })).type).toBe('invalid');
  });

  test('preserves contact along a slanted edge on the solver grid', () => {
    const parts = [
      {
        label: 'a',
        points: [
          { x: 0, y: 0 },
          { x: 1000, y: 0 },
          { x: 0, y: 100 },
        ],
      },
      {
        label: 'b',
        points: [
          { x: 500, y: 0 },
          { x: 500, y: 50 },
          { x: 0, y: 50 },
        ],
      },
    ];
    const zero = { ...job, parts, spacing: 0 };
    // Both hypotenuses lie on x + 10y = 1000.
    const first = { ...a, x: 0, y: 0 };
    const second = { ...b, x: 100.000006, y: 39.9999994 };

    expect(inspectPlacement(zero, sheet(first, second)).type).toBe('ready');
    expect(inspectPlacement(zero, sheet(first, { ...second, y: second.y - 0.001 })).type).toBe('invalid');
  });

  test('checks the actual clearance inside a concave part with overlapping bounding boxes', () => {
    const parts = [
      {
        label: 'L',
        points: [
          { x: 0, y: 0 },
          { x: 500, y: 0 },
          { x: 500, y: 50 },
          { x: 50, y: 50 },
          { x: 50, y: 500 },
          { x: 0, y: 500 },
        ],
      },
      { label: 'small', points: rectangle(200, 200) },
    ];

    expect(inspectPlacement({ ...job, parts }, sheet(a, { ...b, x: 90, y: 90 })).type).toBe('ready');
    expect(inspectPlacement({ ...job, parts }, sheet(a, { ...b, x: 89.9, y: 90 })).type).toBe('invalid');
  });
});

describe('Smart Nest custom stock', () => {
  const stock = {
    holes: [rectangle(10, 10).map(({ x, y }) => ({ x: x + 50, y: y + 50 }))],
    outline: [
      [0, 0],
      [200, 0],
      [200, 200],
      [130, 200],
      [130, 100],
      [110, 100],
      [110, 200],
      [0, 200],
    ].map(([x, y]) => ({ x, y })),
  };
  const check = (x: number, y: number, w: number, h: number, spacing = 0) =>
    inspectPlacement(
      { ...job, parts: [{ label: 'part', points: rectangle(w, h) }], spacing, stock },
      sheet({ ...a, x, y }),
    ).type;

  test('checks the entire outline, including a notch between two vertices and a covered hole', () => {
    expect(check(90, 150, 60, 20)).toBe('invalid');
    expect(check(40, 40, 30, 30)).toBe('invalid');
    expect(check(50, 50, 10, 10)).toBe('invalid');
    expect(check(10, 10, 20, 20)).toBe('ready');
  });

  test('enforces clearance at the outer edge, concave edges and holes', () => {
    expect(check(0, 0, 20, 20)).toBe('ready');
    expect(check(9, 10, 20, 20, 10)).toBe('invalid');
    expect(check(80, 150, 20, 20, 10)).toBe('ready');
    expect(check(81, 150, 20, 20, 10)).toBe('invalid');
    expect(check(70, 40, 20, 40, 10)).toBe('ready');
    expect(check(69, 40, 20, 40, 10)).toBe('invalid');
  });
});
