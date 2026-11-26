import { readFileSync } from 'fs';
import { join } from 'path';

import { PNG } from 'pngjs';

import claheDefault, { claheGray, claheRgba, getTileGrid } from './clahe';

/** A grey PNG fixture as one value per pixel (see __fixtures__/make-clahe-fixtures.py). */
const readGray = (file: string): { gray: Uint8Array; height: number; width: number } => {
  const png = PNG.sync.read(readFileSync(join(__dirname, '__fixtures__', file)));
  const gray = new Uint8Array(png.width * png.height);

  for (let i = 0; i < gray.length; i += 1) gray[i] = png.data[i * 4];

  return { gray, height: png.height, width: png.width };
};

const maxAbsDiff = (a: ArrayLike<number>, b: ArrayLike<number>): number => {
  let max = 0;

  for (let i = 0; i < a.length; i += 1) max = Math.max(max, Math.abs(a[i] - b[i]));

  return max;
};

/** Standard deviation of the values at the given indices: how spread out (contrasty) that region is. */
const spread = (data: ArrayLike<number>, indices: number[]): number => {
  const mean = indices.reduce((sum, i) => sum + data[i], 0) / indices.length;

  return Math.sqrt(indices.reduce((sum, i) => sum + (data[i] - mean) ** 2, 0) / indices.length);
};

/** Deterministic pseudo-random bytes, so the specs need no fixture for plain noise. */
const noise = (size: number, low: number, high: number, seed = 1): Uint8Array => {
  const out = new Uint8Array(size);
  let state = seed;

  for (let i = 0; i < size; i += 1) {
    state = (state * 1664525 + 1013904223) % 4294967296;
    out[i] = low + Math.floor((state / 4294967296) * (high - low + 1));
  }

  return out;
};

const allIndices = (size: number): number[] => Array.from({ length: size }, (_, i) => i);

describe('claheGray', () => {
  describe('matches OpenCV createCLAHE().apply()', () => {
    // The last digit may differ where OpenCV's rounding of an exact .5 goes the other way.
    test.each([
      ['both sides divide by the grid', 'clahe-even-64x48-c2-4x4', 2, 4, 4],
      ['neither side divides', 'clahe-uneven-131x97-c3-7x5', 3, 7, 5],
      ['only the width divides (OpenCV then pads both sides)', 'clahe-half-uneven-60x47-c4-5x3', 4, 5, 3],
    ])('%s', (_, name, clipLimit, tilesX, tilesY) => {
      const { gray, height, width } = readGray(`${name}.png`);
      const expected = readGray(`${name}.expected.png`).gray;
      const result = claheGray(gray, width, height, { clipLimit, opencvCompatible: true, tilesX, tilesY });

      expect(result).toHaveLength(expected.length);
      expect(maxAbsDiff(result, expected)).toBeLessThanOrEqual(1);
    });
  });

  describe('is local', () => {
    const size = 64;
    const dark = noise(size * size, 20, 60, 1);
    const bright = noise(size * size, 180, 220, 2);
    // dark picture on the left, bright one on the right, in one 128 x 64 buffer
    const joined = new Uint8Array(2 * size * size);

    for (let y = 0; y < size; y += 1) {
      joined.set(dark.subarray(y * size, (y + 1) * size), y * 2 * size);
      joined.set(bright.subarray(y * size, (y + 1) * size), y * 2 * size + size);
    }

    const result = claheGray(joined, 2 * size, size, { clipLimit: 3, tilesX: 8, tilesY: 4 });
    const column = (from: number, to: number): number[] =>
      allIndices(2 * size * size).filter((i) => i % (2 * size) >= from && i % (2 * size) < to);

    test('a dark region and a bright region each get their own contrast stretched', () => {
      const left = column(0, size);
      const right = column(size, 2 * size);

      expect(spread(result, left)).toBeGreaterThan(spread(joined, left) * 1.5);
      expect(spread(result, right)).toBeGreaterThan(spread(joined, right) * 1.5);
      // and they stay a dark region and a bright region
      expect(Math.max(...left.map((i) => result[i]))).toBeLessThan(Math.min(...right.map((i) => result[i])) + 128);
    });

    test('two pictures in one buffer come out as they do on their own, away from where they meet', () => {
      const alone = claheGray(dark, size, size, { clipLimit: 3, tilesX: 4, tilesY: 4 });
      // Tiles are 16 px: only the half tile next to the seam blends with the neighbouring picture.
      const untouched = size - 8;

      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < untouched; x += 1) {
          expect(result[y * 2 * size + x]).toBe(alone[y * size + x]);
        }
      }
    });
  });

  describe('clip limit', () => {
    const size = 64;
    const gray = noise(size * size, 90, 150, 3);
    const indices = allIndices(size * size);
    const run = (clipLimit: number) => claheGray(gray, size, size, { clipLimit, tilesX: 4, tilesY: 4 });

    test('a higher limit stretches the contrast further', () => {
      const mild = spread(run(2), indices);
      const strong = spread(run(4), indices);

      expect(mild).toBeGreaterThan(spread(gray, indices));
      expect(strong).toBeGreaterThan(mild);
    });

    test('a limit of 0 leaves the picture as it was, and the effect grows smoothly from there', () => {
      expect(maxAbsDiff(run(0), gray)).toBeLessThanOrEqual(1);

      const change = (clipLimit: number) => {
        const out = run(clipLimit);

        return indices.reduce((sum, i) => sum + Math.abs(out[i] - gray[i]), 0) / indices.length;
      };

      expect(change(0.1)).toBeLessThan(change(0.5));
      expect(change(0.5)).toBeLessThan(change(1));
      expect(change(0.1)).toBeLessThan(change(1) / 4);
    });

    test('a negative limit means no clipping: plain adaptive equalisation, the strongest', () => {
      expect(spread(run(-1), indices)).toBeGreaterThan(spread(run(4), indices));
    });

    test('the result does not depend on how many pixels a tile holds', () => {
      // the same picture at 1x and 4x (each pixel repeated 4 x 4): the small one has 64 pixels per tile
      const small = noise(32 * 32, 60, 200, 8);
      const big = new Uint8Array(128 * 128);

      for (let y = 0; y < 128; y += 1) {
        for (let x = 0; x < 128; x += 1) big[y * 128 + x] = small[(y >> 2) * 32 + (x >> 2)];
      }

      for (const clipLimit of [0.2, 1, 3]) {
        const a = claheGray(small, 32, 32, { clipLimit, tilesX: 4, tilesY: 4 });
        const b = claheGray(big, 128, 128, { clipLimit, tilesX: 4, tilesY: 4 });
        let total = 0;

        // compare at the centre of each 4 x 4 block; only the blend between tiles differs slightly
        for (let y = 0; y < 32; y += 1) {
          for (let x = 0; x < 32; x += 1) total += Math.abs(a[y * 32 + x] - b[(y * 4 + 2) * 128 + x * 4 + 2]);
        }

        expect(total / (32 * 32)).toBeLessThan(2);
      }
    });

    test('opencvCompatible: whole-pixel clipping cannot go below one pixel per level', () => {
      const compat = (clipLimit: number) =>
        claheGray(gray, size, size, { clipLimit, opencvCompatible: true, tilesX: 4, tilesY: 4 });

      // 256 pixels per tile: every limit up to 1 clips to the same one pixel
      expect(Array.from(compat(0.1))).toEqual(Array.from(compat(1)));
      expect(Array.from(compat(-1))).toEqual(Array.from(compat(0)));
    });
  });

  describe('mask', () => {
    const width = 48;
    const height = 32;
    const gray = noise(width * height, 60, 200, 4);
    const mask = new Uint8Array(width * height).fill(1);
    const options = { clipLimit: 3, tilesX: 3, tilesY: 2 };

    // an unmasked block in the middle
    for (let y = 8; y < 20; y += 1) mask.fill(0, y * width + 10, y * width + 30);

    test('masked-out pixels are not changed', () => {
      const result = claheGray(gray, width, height, options, mask);

      for (let i = 0; i < gray.length; i += 1) {
        if (!mask[i]) expect(result[i]).toBe(gray[i]);
      }
    });

    test('masked-out pixels do not influence the others', () => {
      const other = gray.slice();

      for (let i = 0; i < other.length; i += 1) {
        if (!mask[i]) other[i] = 255 - other[i];
      }

      const a = claheGray(gray, width, height, options, mask);
      const b = claheGray(other, width, height, options, mask);

      for (let i = 0; i < gray.length; i += 1) {
        if (mask[i]) expect(b[i]).toBe(a[i]);
      }
    });

    test('with everything masked out the picture comes back as it was', () => {
      const result = claheGray(gray, width, height, options, new Uint8Array(width * height));

      expect(Array.from(result)).toEqual(Array.from(gray));
    });
  });

  describe('edge cases', () => {
    test.each([
      ['a single pixel', 1, 1, { clipLimit: 2, tilesX: 8, tilesY: 8 }],
      ['more tiles than pixels', 5, 3, { clipLimit: 2, tilesX: 40, tilesY: 40 }],
      ['zero tiles', 16, 16, { clipLimit: 2, tilesX: 0, tilesY: 0 }],
      ['fractional tiles', 16, 16, { clipLimit: 2, tilesX: 2.7, tilesY: 3.2 }],
      ['one row', 40, 1, { clipLimit: 2, tilesX: 4, tilesY: 4 }],
    ])('%s', (_, width, height, options) => {
      const gray = noise(width * height, 0, 255, 5);
      const result = claheGray(gray, width, height, options);

      expect(result).toHaveLength(width * height);
      expect(Array.from(result).every((v) => Number.isInteger(v) && v >= 0 && v <= 255)).toBe(true);
    });

    test('an empty picture gives an empty result', () => {
      expect(claheGray(new Uint8Array(0), 0, 0, { clipLimit: 2, tilesX: 8, tilesY: 8 })).toHaveLength(0);
      expect(claheGray(new Uint8Array(0), 0, 10, { clipLimit: 2, tilesX: 8, tilesY: 8 })).toHaveLength(0);
    });

    test('the input buffer is not modified', () => {
      const gray = noise(32 * 32, 0, 255, 6);
      const copy = gray.slice();

      claheGray(gray, 32, 32, { clipLimit: 4, tilesX: 4, tilesY: 4 });

      expect(Array.from(gray)).toEqual(Array.from(copy));
    });
  });
});

describe('claheRgba', () => {
  const width = 32;
  const height = 32;
  const options = { clipLimit: 3, tilesX: 4, tilesY: 4 };
  const luma = noise(width * height, 90, 160, 7);
  const data = new Uint8ClampedArray(width * height * 4);

  // left half grey, right half a colour (r > g > b by fixed amounts); a transparent strip on top
  for (let i = 0; i < width * height; i += 1) {
    const coloured = i % width >= width / 2;

    data[i * 4] = luma[i] + (coloured ? 30 : 0);
    data[i * 4 + 1] = luma[i];
    data[i * 4 + 2] = luma[i] - (coloured ? 20 : 0);
    data[i * 4 + 3] = i < 4 * width ? 0 : i % 3 === 0 ? 128 : 255;
  }

  const result = claheRgba(data, width, height, options);

  test('is the default export', () => {
    expect(claheDefault).toBe(claheRgba);
  });

  test('alpha is never changed', () => {
    for (let i = 0; i < width * height; i += 1) expect(result[i * 4 + 3]).toBe(data[i * 4 + 3]);
  });

  test('fully transparent pixels keep their colour', () => {
    expect(Array.from(result.subarray(0, 4 * width * 4))).toEqual(Array.from(data.subarray(0, 4 * width * 4)));
  });

  test('something does change in the visible part', () => {
    expect(maxAbsDiff(result, data)).toBeGreaterThan(10);
  });

  test('grey pixels stay grey', () => {
    for (let i = 4 * width; i < width * height; i += 1) {
      if (i % width < width / 2) {
        expect(result[i * 4]).toBe(result[i * 4 + 1]);
        expect(result[i * 4 + 1]).toBe(result[i * 4 + 2]);
      }
    }
  });

  test('coloured pixels keep the differences between their channels', () => {
    let checked = 0;

    for (let i = 4 * width; i < width * height; i += 1) {
      const [r, g, b] = [result[i * 4], result[i * 4 + 1], result[i * 4 + 2]];

      // a channel pushed to 0 or 255 is clamped there, which is the one case the differences give way
      if (i % width >= width / 2 && Math.min(r, g, b) > 0 && Math.max(r, g, b) < 255) {
        checked += 1;
        expect(r - g).toBe(30);
        expect(g - b).toBe(20);
      }
    }

    expect(checked).toBeGreaterThan(100);
  });

  test('transparent pixels do not influence the visible ones', () => {
    const other = data.slice();

    for (let i = 0; i < 4 * width; i += 1) other.set([255, 0, 255], i * 4);

    const fromOther = claheRgba(other, width, height, options);

    expect(Array.from(fromOther.subarray(4 * width * 4))).toEqual(Array.from(result.subarray(4 * width * 4)));
  });

  test('the input buffer is not modified', () => {
    const copy = data.slice();

    claheRgba(data, width, height, options);

    expect(Array.from(data)).toEqual(Array.from(copy));
  });
});

describe('getTileGrid', () => {
  test.each([
    [800, 400, 100, { tilesX: 8, tilesY: 4 }],
    [790, 394, 100, { tilesX: 8, tilesY: 4 }],
    [1000, 300, 160, { tilesX: 6, tilesY: 2 }],
    [50, 20, 100, { tilesX: 1, tilesY: 1 }],
    [100, 100, 0, { tilesX: 100, tilesY: 100 }],
  ])('%i x %i with %i px tiles', (width, height, tileSize, expected) => {
    expect(getTileGrid(width, height, tileSize)).toEqual(expected);
  });
});
