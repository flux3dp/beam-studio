import { type CenterlineSource, traceCenterline } from './centerline';

const settings = { cutoff: 0, optimize: 0.85, smoothing: 1, speckle: 2, threshold: 128 };
const empty = { contours: 0, d: '', segments: 0 };

const raster = (
  width: number,
  height: number,
  ink: (x: number, y: number) => boolean,
  gray = 0,
  alpha = 255,
): CenterlineSource => {
  const data = new Uint8Array(width * height * 4);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!ink(x, y)) continue;

      const i = (y * width + x) * 4;

      data[i] = data[i + 1] = data[i + 2] = gray;
      data[i + 3] = alpha;
    }
  }

  return { height, pixels: data.buffer, width };
};

it.each([1, 2, 3, 8, 11, 30])('reduces a %i px wide bar to one centered open segment', (width) => {
  const image = raster(90, 40, (x, y) => x >= 10 && x < 85 && y >= 3 && y < width + 3);
  const { contours, d, segments } = traceCenterline(image, settings);
  const [x1, y1, x2, y2] = d.match(/[\d.]+/g)!.map(Number);

  expect([contours, segments]).toEqual([1, 1]);
  expect(d).not.toContain('Z');
  expect(Math.abs(y1 - (3 + width / 2))).toBeLessThanOrEqual(0.5);
  expect(y1).toBe(y2);
  expect(x1).toBeGreaterThanOrEqual(10);
  expect(x2).toBeLessThan(85);
  expect(x2 - x1).toBeGreaterThanOrEqual(75 - width);
});

it('keeps diagonal neighbors connected and avoids introducing a tiny triangle around a corner', () => {
  const diagonal = raster(9, 9, (x, y) => x === y);
  const corner = raster(9, 9, (x, y) => x === 8 || y === 0);

  expect(traceCenterline(diagonal, settings).d).toBe('M0.5 0.5L8.5 8.5');
  expect(traceCenterline(corner, settings)).toMatchObject({ contours: 1, segments: 2 });
});

it.each([0, 2, 4])('emits each arm of a cross once with shared endpoints, radius %i', (r) => {
  const image = raster(23, 23, (x, y) => Math.min(Math.abs(x - 11), Math.abs(y - 11)) <= r);
  const { contours, d, segments } = traceCenterline(image, settings);

  expect([contours, segments]).toEqual([4, 4]);
  expect(d.match(/11\.5 11\.5/g)).toHaveLength(4);
  expect(d).not.toContain('Z');
});

it('preserves a tee and a separate line without connecting the gap', () => {
  const image = raster(19, 21, (x, y) => (x === 9 && y < 10) || y === 10 || y === 20);
  const result = traceCenterline(image, settings);

  expect(result).toMatchObject({ contours: 4, segments: 4 });
  expect(result.d.match(/9\.5 10\.5/g)).toHaveLength(3);
  expect(result.d).toContain('M0.5 20.5L18.5 20.5');
});

it('walks a closed annulus exactly once even when simplified', () => {
  const image = raster(121, 121, (x, y) => Math.abs(Math.hypot(x - 60, y - 60) - 50) <= 6);
  const raw = traceCenterline(image, { ...settings, optimize: 0 });
  const simplified = traceCenterline(image, { ...settings, optimize: 2 });

  expect(raw.contours).toBe(1);
  expect(simplified.d).toMatch(/^M[\d. L]+Z$/);
  expect(simplified.segments).toBeLessThan(raw.segments);
  expect(simplified.segments).toBeGreaterThan(6);
});

it('filters detached speckles and fills pinholes without collapsing retained loops', () => {
  const image = raster(18, 9, (x, y) => (y < 5 && !(x === 7 && y === 2)) || (y === 8 && x < 2));

  expect(traceCenterline(image, settings)).toEqual({ contours: 1, d: 'M2.5 2.5L15.5 2.5', segments: 1 });

  const result = traceCenterline(image, { ...settings, optimize: 5, speckle: 0 });
  const strokes = result.d.split('M').slice(1);

  expect(result).toMatchObject({ contours: 5, segments: 7 });
  expect(new Set(strokes).size).toBe(5);
  expect(strokes).toContain('0.5 8.5L1.5 8.5');

  const tiny = raster(3, 3, (x, y) => x !== 1 || y !== 1);

  expect(traceCenterline(tiny, { ...settings, optimize: 5, speckle: 0 }).d).toMatch(/^M[\d. L]+Z$/);
});

it('applies inclusive brightness after alpha compositing, excludes transparent edges and supports inversion', () => {
  const mark = (x: number, y: number) => x >= 2 && x < 7 && y === 1;
  const white = raster(10, 3, mark, 255);
  const gray = raster(10, 3, mark, 0, 127);
  const expected = 'M2.5 1.5L6.5 1.5';

  expect(traceCenterline(white, settings)).toEqual(empty);
  expect(traceCenterline(white, { ...settings, threshold: 255 }).d).toBe(expected);
  expect(traceCenterline(white, { ...settings, invert: true }).d).toBe(expected);
  expect(traceCenterline(gray, { ...settings, cutoff: 128 }).d).toBe(expected);
  expect(traceCenterline(gray, { ...settings, threshold: 127 })).toEqual(empty);
  expect(traceCenterline(gray, { ...settings, cutoff: 129, threshold: 255 })).toEqual(empty);
});

it('preserves strokes at image edges but ignores isolated dots', () => {
  const line = raster(1, 2601, () => true);

  expect(traceCenterline(line, { ...settings, optimize: 0 }).d).toBe('M0.5 0.5L0.5 2600.5');
  expect(
    traceCenterline(
      raster(1, 1, () => true),
      { ...settings, speckle: 0 },
    ),
  ).toEqual(empty);
  expect(
    traceCenterline(
      raster(4, 10, () => false),
      settings,
    ),
  ).toEqual(empty);
});

it('rejects excessive stroke counts before returning partial geometry and allows a stricter area filter', () => {
  const image = raster(640, 320, (x, y) => x % 4 !== 3 && y % 2 === 0);

  expect(() => traceCenterline(image, settings)).toThrow(RangeError);
  expect(traceCenterline(image, { ...settings, speckle: 3 })).toEqual(empty);
});
