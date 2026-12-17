import { mat4 } from 'gl-matrix';

import { isFlatVectorJob, paintFlatVectors } from './flatVectors';

function segment(g = 1, offset = 0, tag = 0) {
  return new Float32Array([g, 0, 0, 0, offset, tag, 0, 0, 0, g, 10, -5, 0, offset, tag, 1, 3, 0]);
}

const frame = {
  bed: { height: 10, width: 20 },
  head: null,
  invert: false,
  scale: 5,
  showTraversal: false,
  time: 2,
  view: mat4.ortho(mat4.create(), 0, 20, -10, 0, -1, 1),
};

function createContext() {
  const canvas = document.createElement('canvas');

  canvas.width = 200;
  canvas.height = 100;

  return canvas.getContext('2d')!;
}

it('restricts the lightweight renderer to small, complete, untagged flat jobs', () => {
  expect(isFlatVectorJob(segment())).toBe(true);
  expect(isFlatVectorJob(segment(0))).toBe(true);
  expect(isFlatVectorJob(null)).toBe(false);
  expect(isFlatVectorJob(segment().subarray(1))).toBe(false);
  expect(isFlatVectorJob(segment(1, -2))).toBe(false);
  expect(isFlatVectorJob(new Float32Array(18 * 4097))).toBe(false);

  for (const index of [1, 2, 6, 7]) {
    const invalid = segment();

    invalid[index] = Number.NaN;
    expect(isFlatVectorJob(invalid)).toBe(false);
  }

  for (const t of [1, 5, 6, 7, 11, 12]) expect(isFlatVectorJob(segment(1, 0, t))).toBe(false);
});

it('projects machine coordinates using the framebuffer and clips the line at elapsed travel + cut time', () => {
  const ctx = createContext();

  paintFlatVectors(ctx, segment(), frame);

  const [x, y] = jest.mocked(ctx.lineTo).mock.calls.at(-1)!;

  expect(x).toBeCloseTo(50);
  expect(y).toBeCloseTo(25);
  expect(ctx.strokeStyle).toBe('#000000');
});

it.each([
  [0, 5],
  [5, 0],
  [0, 0],
])('draws the head on an axis at (%d, %d)', (x, y) => {
  const ctx = createContext();

  paintFlatVectors(ctx, segment(0), { ...frame, head: [x, y] });

  const [horizontal, vertical] = jest.mocked(ctx.lineTo).mock.calls;

  expect(horizontal?.[1]).toBeCloseTo(y * 10);
  expect(vertical?.[0]).toBeCloseTo(x * 10);
});

it('retains the bed offset, display inversion, tool position and travel toggle', () => {
  const ctx = createContext();

  paintFlatVectors(ctx, segment(0), frame);
  expect(ctx.lineTo).not.toHaveBeenCalled();

  paintFlatVectors(ctx, segment(0), {
    ...frame,
    head: [3, 2],
    invert: true,
    origin: { x: 2, y: 1 },
    showTraversal: true,
  });

  const [x, y] = jest.mocked(ctx.strokeRect).mock.calls.at(-1)!;

  expect(x).toBeCloseTo(-20);
  expect(y).toBeCloseTo(-10);
  expect(ctx.lineTo).toHaveBeenCalledTimes(3);
  expect(ctx.fillStyle).toBe('#000000');
});
