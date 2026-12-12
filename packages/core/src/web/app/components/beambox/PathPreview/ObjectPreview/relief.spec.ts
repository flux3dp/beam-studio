import { bakeRelief } from './relief';

const raster = (values: number[]) => new Uint8ClampedArray(values.flatMap((gray) => [gray, gray, gray, 255]));

describe('engraving relief', () => {
  test('ignores white and transparent black, and scales grayscale by visible coverage', () => {
    expect(bakeRelief(new Uint8ClampedArray([0, 0, 0, 0, 255, 255, 255, 255]), 2, 1)).toBeUndefined();

    const row = new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 128, 128, 128, 128, 255, 255, 255, 255, 255]);

    expect(bakeRelief(row, 4, 1)?.pixels.filter((_, i) => i % 4 === 3)).toEqual(new Uint8Array([255, 128, 127, 0]));
  });

  test('tilts the left and right walls into the mark, with a level floor and no slope in V', () => {
    const row = raster([255, 255, 0, 0, 0, 0, 0, 255, 255]);
    const { pixels } = bakeRelief(row, 9, 1)!;

    expect(pixels[2 * 4]).toBeGreaterThan(128);
    expect(pixels[6 * 4]).toBeLessThan(128);
    expect(pixels[2 * 4] + pixels[6 * 4]).toBe(256);
    expect(pixels.slice(16, 20)).toEqual(new Uint8Array([128, 128, 0, 255]));
    expect(pixels.filter((_, i) => i % 4 === 1).every((g) => g === 128)).toBe(true);
  });

  test('maps a downward image step to negative V and the bottom wall to positive V', () => {
    const { pixels } = bakeRelief(raster([255, 0, 0, 0, 255]), 1, 5)!;

    expect(pixels[5]).toBeLessThan(128);
    expect(pixels[13]).toBeGreaterThan(128);
    expect(pixels[4]).toBe(128);
    expect(pixels[6]).toBeGreaterThan(0);
  });

  test('skips a constant field, even for one pixel, without carving the image boundary', () => {
    expect(bakeRelief(raster([45]), 1, 1)).toBeUndefined();
    expect(bakeRelief(raster(Array(12).fill(0)), 4, 3)).toBeUndefined();
  });
});
