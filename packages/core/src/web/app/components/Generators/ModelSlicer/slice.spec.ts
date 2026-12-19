import { meshFromTriangles, parseSTL, sampleMesh } from './mesh';
import { compare } from './slice';
import type { Settings, XYZ } from './types';
import { MAX_BYTES, MAX_FACES } from './types';

const config: Settings = {
  axis: 'Z',
  bed: [300, 210],
  diameter: 0,
  height: null,
  offsets: null,
  spacing: 0,
  thickness: 3,
  unit: 'mm',
};

function box(width: number, depth: number, height: number, origin: XYZ = [0, 0, 0]) {
  const points = Array.from(
    { length: 8 },
    (_, i): XYZ => [origin[0] + (i & 1 ? width : 0), origin[1] + (i & 2 ? depth : 0), origin[2] + (i & 4 ? height : 0)],
  );
  const faces = [
    [0, 2, 3, 1],
    [4, 5, 7, 6],
    [0, 1, 5, 4],
    [1, 3, 7, 5],
    [3, 2, 6, 7],
    [2, 0, 4, 6],
  ];

  return faces
    .flatMap(([a, b, c, d]) => [
      [a, b, c],
      [a, c, d],
    ])
    .map((face) => face.map((i) => points[i]));
}

const sample = box(12, 24, 60);
const run = (triangles: XYZ[][], settings: Partial<Settings> = {}) =>
  compare(meshFromTriangles(triangles), { ...config, ...settings }, jest.fn()).selected;

const build = (triangles: XYZ[][], settings: Partial<Settings> = {}) => {
  const plan = run(triangles, settings);

  if ('error' in plan) throw new Error(plan.error);

  return plan;
};

function binary(triangles: XYZ[][]) {
  const view = new DataView(new ArrayBuffer(84 + triangles.length * 50));

  view.setUint32(80, triangles.length, true);
  triangles.forEach((face, i) => face.flat().forEach((value, j) => view.setFloat32(96 + 50 * i + j * 4, value, true)));

  return view.buffer;
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('local STL', () => {
  it('reads ASCII and binary even with a misleading header', () => {
    const solid = binary(sample);

    new Uint8Array(solid).set(new TextEncoder().encode('solid'));

    const ascii = [
      'solid Box',
      ...sample.map((face) =>
        ['facet normal 0 0 1', 'outer loop', ...face.map((p) => 'vertex ' + p.join(' ')), 'endloop', 'endfacet'].join(
          '\n',
        ),
      ),
      'endsolid Box',
    ].join('\n');

    expect(parseSTL(solid)).toEqual(parseSTL(new TextEncoder().encode(ascii).buffer));
    expect(parseSTL(solid).size).toEqual([12, 24, 60]);
    expect(() => parseSTL(new TextEncoder().encode(ascii.slice(0, -14)).buffer)).toThrow('mesh');
    expect(() => parseSTL(solid.slice(0, -1))).toThrow('mesh');
  });

  it('rejects empty, oversized or malformed geometry before emitting any contours', () => {
    expect(() => parseSTL(new ArrayBuffer(0))).toThrow('file');
    expect(() => parseSTL(new ArrayBuffer(MAX_BYTES + 1))).toThrow('file');

    const many = new ArrayBuffer(84 + (MAX_FACES + 1) * 50);

    new DataView(many).setUint32(80, MAX_FACES + 1, true);
    expect(() => parseSTL(many)).toThrow('limit');
    expect(() => meshFromTriangles([])).toThrow('mesh');
    expect(() =>
      meshFromTriangles([
        [
          [0, 0, 0],
          [1, 1, 1],
          [2, 2, 2],
        ],
      ]),
    ).toThrow('mesh');
    expect(() => meshFromTriangles(sample.slice(1))).toThrow('open');
    expect(() => meshFromTriangles([...sample, sample[0]])).toThrow('open');
    expect(() => meshFromTriangles([...sample, ...box(10, 10, 10, [12, 24, 60])])).toThrow('open');
  });
});

describe('layer plans', () => {
  it('accepts exact 1 mm walls on a single pin and rejects thinner walls', () => {
    expect(build(box(5, 20, 12), { diameter: 3 })).toMatchObject({ count: 4 });
    expect(run(box(4.99, 20, 12), { diameter: 3 })).toMatchObject({ error: 'hole' });
  });

  it('rounds decimal and integer half-layer requests consistently', () => {
    expect(build(box(20, 20, 50), { height: 53.3, thickness: 2.6 }).count).toBe(21);
    expect(build(box(20, 20, 50), { height: 41, thickness: 2 }).count).toBe(21);
  });

  it('computes a complete default build with a true registration hole and progress for all axes', () => {
    const progress = jest.fn();
    const { selected } = compare(sampleMesh(), { ...config, diameter: 3 }, progress);

    expect(selected).toMatchObject({ actual: 60, count: 20 });

    if ('error' in selected) throw new Error(selected.error);

    expect(selected.build.cut).toHaveLength(40);
    expect(selected.build.parts).toHaveLength(20);
    expect(selected.build.engrave).toEqual([]);
    expect(selected.build.cut.every((path) => /^M[\d.,L]+Z$/.test(path))).toBe(true);
    expect(progress).toHaveBeenCalledWith({ axis: 'Z', count: 20, layer: 20 });
    expect([...new Set(progress.mock.calls.map(([p]) => p.axis))]).toEqual(['Z', 'X', 'Y']);
  });

  it('keeps the model proportional at a whole number of layers and compares all three directions', () => {
    const { axes, selected } = compare(meshFromTriangles(sample), { ...config, height: 61 }, jest.fn());

    expect(selected).toMatchObject({ actual: 60, count: 20, minimum: 288, size: [12, 24], target: 61 });
    expect(axes).toMatchObject({ X: { count: 4 }, Y: { count: 8 }, Z: { count: 20 } });
    expect(build(box(1, 1, 1), { thickness: 2.54, unit: 'in' })).toMatchObject({ count: 10, target: 25.4 });
    expect(run(sample, { height: 300 })).toMatchObject({ error: 'layers' });
  });

  it('packs across pages at 1:1, reverses layout rotation and preserves a complete cut partition', () => {
    const { build: plan } = build(sample, { bed: [50, 12], diameter: 2 });

    expect(plan.pages).toHaveLength(10);
    expect(plan.widthMm).toBe(50);
    expect(plan.heightMm).toBe(12);
    expect(plan.parts[0]).toMatchObject({
      cuts: [0, 1],
      position: [0, -0, 1.5],
      rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2],
    });
    expect(plan.parts[19].position[2]).toBe(58.5);
    expect(plan.cut[1]).toContain('240');
    expect(plan.cut[1]).toContain('120');
    expect(plan.pages.flat()).toEqual(plan.cut.map((_, i) => i));
    expect(plan.parts.flatMap(({ cuts }) => cuts)).toEqual(plan.pages.flat());
    expect(run(sample, { bed: [23, 23] })).toMatchObject({ error: 'bed' });
    expect(run(box(12, 24, 120), { bed: [24, 12] })).toMatchObject({ error: 'limit' });
  });

  it('preserves an existing void and chooses hole centres in common solid material only', () => {
    const tube = [...box(40, 40, 12), ...box(12, 12, 10, [14, 14, 1])];

    expect(build(tube).minimum).toBe(1456);

    const plan = build(tube, { diameter: 3, spacing: 12 });

    expect(plan.build.parts.every(({ cuts }) => cuts.length === 4)).toBe(true);
    expect(plan.minimum).toBeCloseTo(1456 - 2 * Math.PI * 1.5 ** 2, 1);
    expect(run(tube, { diameter: 3, offsets: [0, 0] })).toMatchObject({ error: 'hole', layer: 1 });
    expect(run(tube, { diameter: 3, offsets: [18, 0] })).toMatchObject({ error: 'hole' });
    expect(run(tube, { diameter: 3, spacing: 3.5 })).toMatchObject({ error: 'hole' });
    expect(build(tube, { diameter: 3, offsets: [12, 0] }).offsets).toEqual([12, 0]);
  });

  it('retains multiple pieces joined by a bridge while blocking floating pieces and empty levels', () => {
    const legs = [...box(6, 12, 6), ...box(6, 12, 6, [18, 0, 0])];

    expect(run(legs)).toMatchObject({ error: 'contact' });

    const plan = build([...legs, ...box(26, 14, 3, [-1, -1, 6])]);

    expect(plan.build.parts).toHaveLength(5);
    expect(plan.build.parts.map((part) => part.position[0])).toEqual([-9, 9, -9, 9, 0]);
    expect(run([...legs, ...box(24, 12, 3, [0, 0, 10])])).toMatchObject({ error: 'section', layer: 3 });
  });
});
