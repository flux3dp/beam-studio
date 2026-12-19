import { compileMapping, density, paint, paintPreview } from './mapping';
import type { Profile } from './model';

const makeProfile = (caps: number[], gamma = 1): Profile => ({
  chart: {
    columns: 32,
    material: 'Birch',
    settings: caps.map((_, i) => ({ power: 35 - i, speed: 240 - 50 * i })),
    size: 4,
  },
  createdAt: '2026-12-20',
  id: 'test',
  name: 'Birch',
  rows: caps.map((contrast) => {
    const response = Array.from({ length: 256 }, (_, i) => contrast * (i / 255) ** gamma);
    const lut = response.map((_, i) => Math.round(255 * (i / 255) ** (1 / gamma)));

    return { contrast, lut, raw: response, response };
  }),
  source: 'demo',
});

it('linearizes a quadratic response using the stored LUT and preserves the material endpoints', () => {
  const map = compileMapping(makeProfile([0.8], 2), [0]);
  const error = (pixels: Uint8Array) =>
    pixels.reduce((sum, pixel, i) => sum + Math.abs(pixel - (255 - 0.8 * i)), 0) / 256;

  expect(error(map.before)).toBeGreaterThan(30);
  expect(error(map.after)).toBeLessThan(1);
  expect(map.after[0]).toBe(255);
  expect(map.after[255]).toBe(51);
  expect(map.command[0]).toBe(0);
});

it('divides the light tones across equal shallow settings, keeping a continuous dark band', () => {
  const map = compileMapping(makeProfile([0.1, 0.1, 0.8]), [2, 1, 0]);

  expect(map.passes).toEqual([
    { end: 16, index: 0, start: 1 },
    { end: 31, index: 1, start: 17 },
    { end: 255, index: 2, start: 32 },
  ]);
  expect(map.before[255]).toBe(51);
  expect(map.after.some((v, i) => i > 0 && v > map.after[i - 1])).toBe(false);
});

it('assigns each non-white pixel once and matches the combined mapping across one to four passes', () => {
  const profile = makeProfile([0.33, 0.8, 0.09, 0.22], 1.6);
  const ramp = Uint8Array.from({ length: 256 }, (_, i) => i);

  for (const selected of [[2], [0, 3], [0, 2, 3], [0, 1, 2, 3]]) {
    const map = compileMapping(profile, selected);
    const contributions = new Uint8Array(256);
    const combined = new Uint8ClampedArray(256 * 4);
    const output = new Uint8ClampedArray(combined.length);

    paint(combined, ramp, map, 'mapped');
    expect(map.passes).toHaveLength(selected.length);
    expect(map.after.some((v, i) => i > 0 && v > map.after[i - 1])).toBe(false);
    for (const index of selected) {
      paint(output, ramp, map, 'mapped', index);
      for (let i = 0; i < 256; i++) {
        if (output[4 * i + 3]) {
          contributions[i]++;
          expect(output[4 * i]).toBe(combined[4 * i]);
        }
      }
    }
    expect(contributions[0]).toBe(0);
    expect(contributions.slice(1).every((v) => v === 1)).toBe(true);
  }
});

it('picks the first available command on a plateau and rejects unavailable settings', () => {
  const profile = makeProfile([0.4, 0.8]);

  profile.rows[0].response = profile.rows[0].response.map((x, i) => (i > 60 && i < 151 ? (0.4 * 60) / 255 : x));

  const map = compileMapping(profile, [0, 1]);

  expect(map.command[31]).toBe(60);
  expect(() => compileMapping(profile, [])).toThrow('settings');
  expect(() => compileMapping(profile, [2])).toThrow('settings');
});

it('composites color and alpha on an unmarked white background', () => {
  expect(
    Array.from(density(Uint8ClampedArray.of(0, 0, 0, 0, 0, 0, 0, 127, 255, 255, 255, 255, 255, 0, 0, 255))),
  ).toEqual([0, 127, 0, 179]);
});

it('averages assigned drives after lookup so fine stripes remain visible in both pass previews', () => {
  const map = compileMapping(makeProfile([0.4, 0.8]), [0, 1]);
  const source = { data: Uint8Array.of(64, 192, 64, 192), height: 1, width: 4 };
  const target = { data: new Uint8ClampedArray(4), height: 1, width: 1 } as ImageData;

  paintPreview(target, source, map, 'mapped', 0);
  expect(target.data[0]).toBe(191);
  paintPreview(target, source, map, 'mapped', 1);
  expect(target.data[0]).toBe(159);
  paintPreview(target, source, map, 'mapped');
  expect(target.data[0]).toBe(95);
});
