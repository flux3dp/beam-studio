import { cleanup } from './cleanup';
import { connect, trace } from './contours';
import type { Raster } from './contours';

function mask(width: number, height: number, solid = false): Raster {
  return { height, pixels: new Uint8Array(width * height).fill(Number(solid)), width };
}

function paint(image: Raster, x: number, y: number, width: number, height: number, value = 1) {
  for (let row = y; row < y + height; row++) {
    const start = row * image.width + x;

    image.pixels.fill(value, start, start + width);
  }
}

describe('Layered Cutting cleanup', () => {
  test('removes slivers from a noisy skyline while preserving windows and the rolling horizon', () => {
    const image = mask(240, 160);

    for (let x = 0; x < image.width; x++) {
      const y = 89 + Math.round(8 * Math.sin(x / 31));

      paint(image, x, y, 1, image.height - y);
    }
    paint(image, 39, 53, 34, 107);
    paint(image, 48, 28, 16, 30);
    paint(image, 98, 79, 118, 81);
    paint(image, 43, 57, 8, 11, 0);
    paint(image, 61, 57, 8, 11, 0);
    paint(image, 52, 33, 7, 13, 0);

    const clean = image.pixels.slice();

    for (let x = 12; x < 216; x += 24) {
      paint(image, x, 4, 1 + (Math.floor(x / 24) % 2), 22);
      paint(image, x, 116, 2, 26, 0);
      paint(image, x, 65, 1, 35);
    }

    const noisy = image.pixels.slice();
    const raw = { ...image, pixels: noisy.slice() };

    expect(connect(raw, 4, 20)).toBe(9);
    expect(trace(raw, 5.5, 80)).toHaveLength(13);

    const changed = cleanup(image, 0.55, 1.6);

    expect(changed).toBe(noisy.filter((p, i) => p !== image.pixels[i]).length);
    expect(changed).toBeGreaterThan(900);
    expect(clean.filter((p, i) => p !== image.pixels[i]).length).toBeLessThan(10);
    expect(connect(image, 4, 20)).toBe(0);
    expect(trace(image, 5.5, 80)).toHaveLength(4);
  });

  test('keeps exactly fitting details and removes the same features at a smaller physical size', () => {
    const image = mask(60, 48);

    paint(image, 8, 0, 2, 21);
    paint(image, 0, 24, 60, 24);
    paint(image, 13, 28, 32, 2, 0);

    const original = image.pixels.slice();

    expect(cleanup(image, 0.8, 1.6)).toBe(0);
    expect(image.pixels).toEqual(original);
    expect(cleanup(image, 0.55, 1.6)).toBe(2 * (21 + 32));
    expect(image.pixels).toEqual(new Uint8Array(60 * 48).fill(1, 60 * 24));
  });

  test('preserves narrow supports between substantial shapes and from a shape to the rim', () => {
    const image = mask(80, 40);

    paint(image, 12, 10, 12, 16);
    paint(image, 49, 10, 12, 16);
    paint(image, 0, 16, 12, 1);
    paint(image, 24, 16, 25, 2);

    const original = image.pixels.slice();

    paint(image, 60, 16, 12, 1);
    expect(cleanup(image, 0.55, 1.6)).toBe(11);
    expect(image.pixels).toEqual(original);
    expect(connect(image, 4, 1)).toBe(0);
  });

  test.each([true, false])('does not introduce specks in uniform material or empty corners (%s)', (solid) => {
    const image = mask(80, 67, solid);

    for (const width of [1.6, 2, 4.4, 1000]) expect(cleanup(image, 0.55, width)).toBe(0);
  });

  test('leaves disabled, sub-pixel and tiny samples alone', () => {
    const image = mask(32, 24);

    paint(image, 8, 4, 1, 10);
    expect(cleanup(image, 0.55, 0)).toBe(0);
    expect(cleanup(image, 2, 1.6)).toBe(0);
    expect(cleanup(image, 0, 1.6)).toBe(0);
    expect(cleanup(image, 0.55, Number.NaN)).toBe(0);
    expect(image.pixels.filter(Boolean)).toHaveLength(10);

    const tiny = mask(6, 7);

    paint(tiny, 3, 1, 1, 3);
    expect(cleanup(tiny, 0.55, 1.6)).toBe(0);
  });
});
