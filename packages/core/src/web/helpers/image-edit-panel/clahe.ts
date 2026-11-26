/**
 * Contrast-limited adaptive histogram equalisation (CLAHE): local contrast enhancement.
 *
 * Written from the description of the algorithm (K. Zuiderveld, "Contrast Limited Adaptive Histogram
 * Equalization", Graphics Gems IV, 1994), not from anyone's source:
 *
 * 1. the picture is cut into a grid of tiles;
 * 2. each tile gets a histogram of its grey levels, clipped at `clipLimit` times the average bin height, the
 *    clipped excess spread back over all bins (this is what limits how far the contrast is stretched);
 * 3. the clipped histogram's cumulative sum becomes that tile's grey -> grey table;
 * 4. every pixel is mapped through the tables of the four tiles nearest to it, blended bilinearly by its
 *    distance to their centres, so no tile border shows.
 *
 * The conventions (tile padding by mirroring, how the excess and its remainder are spread, where tile centres
 * sit) are chosen so an opaque greyscale image gives the same result as OpenCV's `createCLAHE(...).apply()`.
 *
 * Everything here is plain array arithmetic: no DOM, no dependencies, safe in a worker.
 */

const LEVELS = 256;

export interface ClaheOptions {
  /** How far a tile's contrast may be stretched: the histogram is clipped at this multiple of its average bin
   * height, and since the clipped excess is spread back on top, the contrast grows by up to about
   * `clipLimit + 1`. 1 is the weakest setting (not a no-op: skip the call for "off"); 2 is a mild, common one;
   * 4 is strong. Values < 0 (and 0 with `opencvCompatible`) disable clipping, which is the strongest of all;
   * otherwise 0 leaves the picture as it is. */
  clipLimit: number;
  /**
   * Clip in whole pixels, exactly as OpenCV does. Off by default: with whole pixels the limit cannot go below
   * one pixel per grey level, so a tile of a few hundred pixels (a small preview of a large picture) is fully
   * equalised whatever `clipLimit` says, and the preview stops matching the full-size result. The default
   * clips in fractions instead, which gives the same answer at every resolution and fades to "no change" as
   * `clipLimit` goes to 0. With tens of thousands of pixels per tile the two agree within a grey level or two.
   */
  opencvCompatible?: boolean;
  /** Number of tiles across the width. */
  tilesX: number;
  /** Number of tiles down the height. */
  tilesY: number;
}

/**
 * Tile counts for a tile of about `tileSize` pixels. Tiles should be sized in physical units (a few mm on the
 * workarea) and converted to pixels by the caller: a grid given as "8 x 8 whatever the picture" changes the
 * effect with the picture's size, and one tile then spans several pictures laid side by side.
 */
export const getTileGrid = (width: number, height: number, tileSize: number): { tilesX: number; tilesY: number } => ({
  tilesX: Math.max(1, Math.round(width / Math.max(1, tileSize))),
  tilesY: Math.max(1, Math.round(height / Math.max(1, tileSize))),
});

/** Mirrors an index into [0, n): ... 2 1 | 0 1 2 ... n-1 | n-2 n-3 ... (the edge pixel is not repeated). */
const mirror = (i: number, n: number): number => {
  if (n === 1) return 0;

  const period = 2 * (n - 1);
  const m = ((i % period) + period) % period;

  return m < n ? m : period - m;
};

/**
 * The grey -> grey table of every tile, concatenated (tilesY * tilesX tables of 256 entries).
 * `mask`, when given, marks the pixels that count (non-zero); a tile without any keeps every grey as it is.
 */
const buildTileTables = (
  gray: ArrayLike<number>,
  width: number,
  height: number,
  { clipLimit, opencvCompatible, tilesX, tilesY }: ClaheOptions,
  tileWidth: number,
  tileHeight: number,
  mask?: ArrayLike<number>,
): Uint8Array => {
  const tables = new Uint8Array(tilesX * tilesY * LEVELS);
  const hist = new Float64Array(LEVELS);

  for (let ty = 0; ty < tilesY; ty += 1) {
    for (let tx = 0; tx < tilesX; tx += 1) {
      hist.fill(0);

      let count = 0;

      // The grid may reach past the right / bottom edge: those tiles see the picture mirrored.
      for (let y = ty * tileHeight; y < (ty + 1) * tileHeight; y += 1) {
        const row = mirror(y, height) * width;

        for (let x = tx * tileWidth; x < (tx + 1) * tileWidth; x += 1) {
          const idx = row + mirror(x, width);

          if (!mask || mask[idx]) {
            hist[gray[idx]] += 1;
            count += 1;
          }
        }
      }

      const table = tables.subarray((ty * tilesX + tx) * LEVELS, (ty * tilesX + tx + 1) * LEVELS);

      if (count === 0) {
        for (let i = 0; i < LEVELS; i += 1) table[i] = i;

        continue;
      }

      if (!opencvCompatible && clipLimit >= 0) {
        // Fractional clipping: no rounding, so the result does not depend on how many pixels a tile has.
        const limit = (clipLimit * count) / LEVELS;
        let excess = 0;

        for (let i = 0; i < LEVELS; i += 1) {
          if (hist[i] > limit) {
            excess += hist[i] - limit;
            hist[i] = limit;
          }
        }

        const share = excess / LEVELS;

        for (let i = 0; i < LEVELS; i += 1) hist[i] += share;
      } else if (opencvCompatible && clipLimit > 0) {
        const limit = Math.max(1, Math.floor((clipLimit * count) / LEVELS));
        let excess = 0;

        for (let i = 0; i < LEVELS; i += 1) {
          if (hist[i] > limit) {
            excess += hist[i] - limit;
            hist[i] = limit;
          }
        }

        // The excess goes back evenly; what does not divide by 256 goes to evenly spaced bins.
        const share = Math.floor(excess / LEVELS);
        let rest = excess - share * LEVELS;

        if (share > 0) {
          for (let i = 0; i < LEVELS; i += 1) hist[i] += share;
        }

        if (rest > 0) {
          const step = Math.max(1, Math.floor(LEVELS / rest));

          for (let i = 0; i < LEVELS && rest > 0; i += step, rest -= 1) hist[i] += 1;
        }
      }

      const scale = (LEVELS - 1) / count;
      let sum = 0;

      for (let i = 0; i < LEVELS; i += 1) {
        // The fractional path counts a grey level's own bin as half below it, so a flat histogram maps every
        // grey onto itself; OpenCV counts the whole bin.
        const below = opencvCompatible ? sum + hist[i] : sum + hist[i] / 2;

        sum += hist[i];
        table[i] = Math.min(LEVELS - 1, Math.round(below * scale));
      }
    }
  }

  return tables;
};

/**
 * CLAHE on an 8-bit greyscale buffer (`width * height` values). Returns a new buffer; the input is not changed.
 *
 * @param mask optional `width * height` buffer: pixels where it is 0 (e.g. fully transparent ones) neither
 *   count towards the histograms nor are changed.
 */
export const claheGray = (
  gray: ArrayLike<number>,
  width: number,
  height: number,
  options: ClaheOptions,
  mask?: ArrayLike<number>,
): Uint8ClampedArray => {
  const out = new Uint8ClampedArray(width * height);

  if (width <= 0 || height <= 0) return out;

  const tilesX = Math.max(1, Math.min(Math.floor(options.tilesX), width));
  const tilesY = Math.max(1, Math.min(Math.floor(options.tilesY), height));
  // Tiles are whole pixels, so a size the grid does not divide is covered by a slightly larger grid (the part
  // outside sees the picture mirrored). As OpenCV does, when either side needs it both are extended, each by
  // `tiles - size % tiles`: a side that divided evenly still grows by one pixel per tile.
  const exact = width % tilesX === 0 && height % tilesY === 0;
  const tileWidth = exact ? width / tilesX : (width + tilesX - (width % tilesX)) / tilesX;
  const tileHeight = exact ? height / tilesY : (height + tilesY - (height % tilesY)) / tilesY;
  const tables = buildTileTables(
    gray,
    width,
    height,
    { clipLimit: options.clipLimit, opencvCompatible: options.opencvCompatible, tilesX, tilesY },
    tileWidth,
    tileHeight,
    mask,
  );

  // Per column: the two tile columns to blend and the weight of the second (the same for every row).
  const tx1 = new Int32Array(width);
  const tx2 = new Int32Array(width);
  const wx = new Float32Array(width);

  for (let x = 0; x < width; x += 1) {
    const f = x / tileWidth - 0.5;
    const t = Math.floor(f);

    tx1[x] = Math.max(0, t) * LEVELS;
    tx2[x] = Math.min(tilesX - 1, t + 1) * LEVELS;
    wx[x] = f - t;
  }

  for (let y = 0; y < height; y += 1) {
    const f = y / tileHeight - 0.5;
    const t = Math.floor(f);
    const row1 = Math.max(0, t) * tilesX * LEVELS;
    const row2 = Math.min(tilesY - 1, t + 1) * tilesX * LEVELS;
    const wy = f - t;

    for (let x = 0; x < width; x += 1) {
      const idx = y * width + x;
      const v = gray[idx];

      if (mask && !mask[idx]) {
        out[idx] = v;

        continue;
      }

      const top = tables[row1 + tx1[x] + v] * (1 - wx[x]) + tables[row1 + tx2[x] + v] * wx[x];
      const bottom = tables[row2 + tx1[x] + v] * (1 - wx[x]) + tables[row2 + tx2[x] + v] * wx[x];

      out[idx] = Math.round(top * (1 - wy) + bottom * wy);
    }
  }

  return out;
};

/** Luma of an RGB pixel, the weights `helpers/grayscale.ts` uses. */
const luma = (r: number, g: number, b: number): number => Math.round(0.299 * r + 0.587 * g + 0.114 * b);

/**
 * CLAHE on RGBA pixel data (the layout of `ImageData.data`). Only the lightness changes: every pixel's R, G
 * and B move by the same amount its luma moved, so greys stay grey and colours keep their hue. Fully
 * transparent pixels are left out of the histograms and unchanged; alpha is never touched.
 * Returns a new buffer; the input is not changed.
 */
export const claheRgba = (
  data: ArrayLike<number>,
  width: number,
  height: number,
  options: ClaheOptions,
): Uint8ClampedArray => {
  const size = width * height;
  const gray = new Uint8Array(size);
  const mask = new Uint8Array(size);

  for (let i = 0; i < size; i += 1) {
    gray[i] = luma(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
    mask[i] = data[i * 4 + 3] > 0 ? 1 : 0;
  }

  const enhanced = claheGray(gray, width, height, options, mask);
  const out = new Uint8ClampedArray(size * 4);

  for (let i = 0; i < size; i += 1) {
    const delta = enhanced[i] - gray[i];

    // Uint8ClampedArray clamps to 0..255 on assignment.
    out[i * 4] = data[i * 4] + delta;
    out[i * 4 + 1] = data[i * 4 + 1] + delta;
    out[i * 4 + 2] = data[i * 4 + 2] + delta;
    out[i * 4 + 3] = data[i * 4 + 3];
  }

  return out;
};

export default claheRgba;
