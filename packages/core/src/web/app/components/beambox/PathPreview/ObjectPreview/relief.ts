import type { ModelData, ReliefMap } from './types';

const coverage = (rgba: Uint8ClampedArray, p: number) => {
  const lightness = (77 * rgba[p] + 150 * rgba[p + 1] + 29 * rgba[p + 2]) / 256;

  return Math.round((rgba[p + 3] * (255 - lightness)) / 255);
};

/** Positive depth points into the stock. Transparent pixels, including transparent black, leave it unmarked. */
export function bakeRelief(rgba: Uint8ClampedArray, width: number, height: number): ReliefMap | undefined {
  const depth = new Uint8Array(width * height);
  let variation = false;

  for (let i = 0; i < depth.length; i += 1) {
    depth[i] = coverage(rgba, i * 4);

    if (depth[i] !== depth[0]) variation = true;
  }

  // No interior slope exists on an entirely blank or uniformly filled rectangle.
  if (!variation) return undefined;

  const pixels = new Uint8Array(depth.length * 4);
  const softened = new Uint8Array(depth.length);

  // Low-pass the slope input, preserving the source coverage for fine text and the groove floor.
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    const above = y ? row - width : row;
    const below = y + 1 < height ? row + width : row;

    for (let x = 0; x < width; x += 1) {
      const i = row + x;
      const left = x ? i - 1 : i;
      const right = x + 1 < width ? i + 1 : i;

      softened[i] = (depth[i] * 4 + depth[left] + depth[right] + depth[above + x] + depth[below + x] + 4) >> 3;
    }
  }

  // Sobel with clamped borders avoids an artificial groove around the artwork rectangle.
  // The SVG rows run down, but the model's V axis runs up. Both slopes point into a recess.
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    const above = y ? row - width : row;
    const below = y + 1 < height ? row + width : row;

    for (let x = 0; x < width; x += 1) {
      const left = x ? x - 1 : x;
      const right = x + 1 < width ? x + 1 : x;
      const tl = softened[above + left];
      const tr = softened[above + right];
      const bl = softened[below + left];
      const br = softened[below + right];
      const dx = tr + br - tl - bl + 2 * (softened[row + right] - softened[row + left]);
      const dy = tl + tr - bl - br + 2 * (softened[above + x] - softened[below + x]);
      const p = (row + x) * 4;

      pixels[p] = 128 + Math.round((dx * 127) / 1020);
      pixels[p + 1] = 128 + Math.round((dy * 127) / 1020);
      pixels[p + 2] = Math.min(255, (Math.abs(dx) + Math.abs(dy)) / 4);
      pixels[p + 3] = depth[row + x];
    }
  }

  return { height, pixels, width };
}

export function sampleRelief(image: ImageBitmap): Pick<ModelData, 'flatCoverage' | 'relief'> {
  const { height, width } = image;
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  if (!ctx) return {};

  ctx.drawImage(image, 0, 0);

  const rgba = ctx.getImageData(0, 0, width, height).data;
  const relief = bakeRelief(rgba, width, height);

  return relief ? { relief } : { flatCoverage: coverage(rgba, 0) / 255 };
}
