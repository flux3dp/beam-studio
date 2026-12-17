import { getRemainingThumbnailFrame } from './remainingThumbnail';

const segment = (g: number, x: number, x2: number, from: number, to: number) => [
  g,
  x,
  -30,
  0,
  2,
  0,
  0,
  from,
  0,
  g,
  x2,
  -30,
  0,
  2,
  0,
  0,
  to,
  0,
];

it('frames only uncut paths in preview coordinates, including rotary offsets and a partial cut', () => {
  const vertices = new Float32Array([
    ...segment(1, -100, 0, 0, 1),
    ...segment(1, 0, 32, 1, 3),
    ...segment(0, 32, 200, 3, 5),
  ]);

  expect(getRemainingThumbnailFrame(vertices, 2, 3)).toEqual({
    height: 2,
    pixelHeight: 56,
    pixelWidth: 500,
    width: 18,
    x: 15,
    y: -25,
  });
  expect(getRemainingThumbnailFrame(vertices, 3, 3)).toBeNull();
});

it('falls back to the bed when a remaining path has no usable extent', () => {
  expect(getRemainingThumbnailFrame(null, 0, 1)).toBeNull();
  expect(getRemainingThumbnailFrame(new Float32Array(segment(1, 0, Number.NaN, 0, 1)), 0, 1)).toBeNull();
});
