import type { Point } from './field';
import { edgeShear, mapAffine } from './shear';
import { SVGPathData as SVG } from 'svg-pathdata';

import { createField, grid, shearGrid, shearMatrix } from './field';
import { mapPath, preparePath } from './path';
import { checkSize, resample } from './raster';

const box = { height: 60, width: 100, x: 10, y: 20 };
const frame = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
];

test('sequential centered shears are invertible, even with two 45 degree inputs', () => {
  const m = shearMatrix(box, 45, 45);
  const f = createField(shearGrid(box, 45, 45));

  expect(m.a * m.d - m.b * m.c).toBeCloseTo(1);
  expect(f.map(0.5, 0.5).x).toBeCloseTo(60);
  expect(f.map(0.5, 0.5).y).toBeCloseTo(50);
  expect(f.map(0, 0).x).toBeCloseTo(-20);
  expect(() => shearMatrix(box, 90, 0)).toThrow();
});

test('homography maps the four corners and preserves a diagonal line', () => {
  const corners = grid(box, 2);

  corners[3] = { x: 130, y: 108 };

  const f = createField(corners);

  for (const [i, p] of corners.entries()) {
    expect(f.map(i % 2, i >> 1).x).toBeCloseTo(p.x);
    expect(f.map(i % 2, i >> 1).y).toBeCloseTo(p.y);
  }

  const p = f.map(0.3, 0.3);

  expect((p.x - 10) * 88).toBeCloseTo((p.y - 20) * 120);
  expect(p.x).not.toBeCloseTo(46);
});

test('interior Bernstein control bends the interior and preserves all four edges', () => {
  const points = grid(box, 4);

  points[5].y += 10;

  const f = createField(points);

  expect(f.map(0.5, 0.5).y).toBeCloseTo(50 + 10 * (3 / 8) ** 2);
  expect(f.map(0.5, 0).y).toBe(20);
  expect(f.map(1, 0.5).x).toBeCloseTo(110);
});

test('invalid bounds, horizon, crossed and degenerate meshes fail', () => {
  const [a, b, c, d] = grid(box, 2);

  expect(() => grid({ ...box, width: 0 }, 4)).toThrow();
  for (const points of [[], [a, b, d, c], [a, a, a, a], [a, b, c, { x: Infinity, y: 3 }], Array(16).fill(a)]) {
    expect(() => createField(points)).toThrow();
  }
});

test('preserves compound contours, open endpoints and a curved closing edge', () => {
  const points = grid(box, 4);

  points[5].x += 16;

  const d = mapPath(preparePath('M10 20h100v60z m10 10l30 0', box), createField(points));
  const commands = new SVG(d).commands;

  expect(commands.filter((cmd) => cmd.type === SVG.MOVE_TO)).toHaveLength(2);
  expect(commands.filter((cmd) => cmd.type === SVG.CLOSE_PATH)).toHaveLength(1);
  expect(commands.filter((cmd) => cmd.type === SVG.LINE_TO).length).toBeGreaterThan(5);
  expect(d.endsWith('Z')).toBe(false);
});

test('dense independent samples of an S cubic are within the requested destination tolerance', () => {
  const field = createField(grid(box, 2));
  const path = preparePath('M10 50C30 -10 90 110 110 50', box);
  const vertices = new SVG(mapPath(path, field, 0.1)).commands.filter((c) => 'x' in c && 'y' in c);

  for (let i = 0; i <= 1000; i++) {
    const t = i / 1000;
    const s = 1 - t;
    const x = 10 * s ** 3 + 90 * s * s * t + 270 * s * t * t + 110 * t ** 3;
    const y = 50 * s ** 3 - 30 * s * s * t + 330 * s * t * t + 50 * t ** 3;
    const n = vertices.length - 1;
    const j = Math.min(n - 1, Math.floor(t * n));
    const a = vertices[j];
    const b = vertices[j + 1];
    const r = t * n - j;

    expect(Math.hypot(x - a.x - r * (b.x - a.x), y - a.y - r * (b.y - a.y))).toBeLessThan(0.1);
  }
});

test('maps analytic arcs, quadratics, shorthand and degenerate arcs to finite plain geometry', () => {
  const f = createField(grid(box, 2));
  const d = mapPath(
    preparePath('M10 50a50 30 0 0 1 100 0a50 30 0 0 1 -100 0z M10 30q10 10 20 0t20 0a2 2 0 0 0 0 0', box),
    f,
  );
  const bounds = new SVG(d).getBounds();

  expect(bounds.minY).toBeCloseTo(20, 0);
  expect(bounds.maxY).toBeCloseTo(80, 0);
  expect(d).not.toMatch(/[ACQT]|NaN/);
  expect(() => mapPath(preparePath('M10 20Q50 60 90 20', box), f, 1e-18)).toThrow();
});

const src = {
  data: new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 0, 0, 0, 255, 255, 255, 255, 255, 255]),
  height: 2,
  width: 2,
};
const srcBox = { height: 2, width: 2, x: 0, y: 0 };

test('inverse raster mapping respects rotated source coordinates, pixel centers and alpha', () => {
  const f = createField(grid(srcBox, 2));
  const { pixels } = resample(
    src,
    f,
    [
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 0 },
    ],
    1,
  );

  expect(Array.from(pixels.data)).toEqual([0, 0, 255, 255, 255, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 0]);

  const larger = resample(src, f, frame, 2).pixels;

  expect(Array.from(larger.data.slice(4, 8))).toEqual([255, 0, 0, 191]);
});

test('shear raster leaves transparent exterior and finishes progress, dimensions are bounded', () => {
  const progress = jest.fn();
  const f = createField(shearGrid(srcBox, 45, 0));
  const { pixels } = resample(src, f, frame, 2, progress);

  expect(pixels.width).toBe(8);
  expect(pixels.data[4 * 7 + 3]).toBe(0);
  expect(progress).toHaveBeenLastCalledWith(1);
  expect(() => checkSize(4097, 4096)).toThrow();
  expect(() => checkSize(9000, 1)).toThrow();
  expect(() => resample(src, f, [], 1)).toThrow();
});

test.each([2, 4] as const)('a colour landmark follows the nonlinear %i by %i field', (side) => {
  const input = { data: new Uint8ClampedArray(101 * 101 * 4), height: 101, width: 101 };
  const points = grid({ height: 101, width: 101, x: 0, y: 0 }, side);

  if (side === 2) points[1].x -= 24;
  else points[5].y += 25;

  for (let y = 47; y <= 53; y++) {
    for (let x = 47; x <= 53; x++) {
      input.data.set([200, 80, 10, 255], 4 * (x + 101 * y));
    }
  }

  const field = createField(points);
  const output = resample(input, field, frame, 1);
  const landmark = field.map(0.5, 0.5);
  const x = Math.floor(((landmark.x - output.box.x) * output.pixels.width) / output.box.width);
  const y = Math.floor(((landmark.y - output.box.y) * output.pixels.height) / output.box.height);
  const index = 4 * (x + output.pixels.width * y);

  expect(Array.from(output.pixels.data.slice(index, index + 4))).toEqual([200, 80, 10, 255]);
});

test.each([5, 6, 9, 10])('interior point %i accepts ordinary diagonal, horizontal and vertical drags', (index) => {
  for (const [dx, dy] of [[0.6, 0.7], ...[-0.9, 0, 0.9].flatMap((x) => [-0.9, 0, 0.9].map((y) => [x, y]))]) {
    const points = grid(box, 4);

    points[index].x += (dx * box.width) / 3;
    points[index].y += (dy * box.height) / 3;
    expect(() => createField(points)).not.toThrow();
  }
});

test.each([
  [1, 0, -1],
  [2, 0, -1],
  [13, 0, 1],
  [14, 0, 1],
  [4, -1, 0],
  [8, -1, 0],
  [7, 1, 0],
  [11, 1, 0],
])('edge point %i can move one full cell outward', (index, dx, dy) => {
  const points = grid(box, 4);

  points[index].x += (dx * box.width) / 3;
  points[index].y += (dy * box.height) / 3;
  expect(() => createField(points)).not.toThrow();
});

test('rejects a reversed interior and a locally oriented patch whose two ends meet', () => {
  const points = grid(box, 4);

  points[5].x += 3 * box.width;
  expect(() => createField(points)).toThrow('Folded');

  const loop = [
    [0, 0],
    [60, 0],
    [0, 60],
    [0, 0],
  ];
  const wrapped = [1, 0.9, 0.8, 0.7].flatMap((scale) =>
    loop.map(([x, y]) => ({
      x: 12 + (x - 12) * scale,
      y: 12 + (y - 12) * scale,
    })),
  );

  expect(() => createField(wrapped)).toThrow('boundary');
});

test('emits coordinates with at most three decimal places within the endpoint error budget', () => {
  const field = createField(grid(box, 2));
  const d = mapPath(preparePath('M10.1234567 20.9876543L100.00000001 73.9999999', box), field);

  expect(d).toBe('M10.123 20.988L100 74');
});

test('edge shear anchors a rotated edge, slides its opposite parallel to it, and preserves area', () => {
  const anchor = { x: 30, y: 20 };
  const edge = { x: 60, y: 60 };
  const tangent = { x: -4, y: 3 };
  const m = edgeShear(anchor, edge, tangent);
  const apply = (p: Point) => mapAffine(m, p);

  expect(apply(anchor).x).toBeCloseTo(anchor.x);
  expect(apply({ x: 26, y: 23 }).y).toBeCloseTo(23);
  expect(apply(edge).x).toBeCloseTo(56);
  expect(apply(edge).y).toBeCloseTo(63);
  expect(m[0] * m[3] - m[1] * m[2]).toBeCloseTo(1);
  expect(mapAffine(edgeShear(anchor, edge, { x: 3, y: 4 }), edge)).toEqual(edge);
});
