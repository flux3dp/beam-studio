import { soften } from './contours';
import type { Raster } from './contours';

// Estimate the palette before applying any blur. In flat artwork a grey pixel
// along a black/white boundary is coverage, not another sheet. For photographs
// without enough uniform neighbourhoods use the entire distribution instead.
function histogram({ height, pixels, width }: Raster) {
  const all = new Uint32Array(256);
  const interior = new Uint32Array(256);
  let samples = 0;

  for (let i = 0; i < pixels.length; i++) {
    const v = pixels[i];

    all[v]++;

    if (i < width || i >= width * (height - 1) || i % width === 0 || i % width === width - 1) continue;

    if (
      Math.abs(pixels[i - 1] - v) > 8 ||
      Math.abs(pixels[i + 1] - v) > 8 ||
      Math.abs(pixels[i - width] - v) > 8 ||
      Math.abs(pixels[i + width] - v) > 8
    ) {
      continue;
    }

    interior[v]++;
    samples++;
  }

  return { all, bins: samples > pixels.length * 0.6 ? interior : all };
}

// Multi-level Otsu. Maximise the sum of (class sum)² / class weight over
// contiguous tonal ranges. Prefix sums keep the cost bounded at 6 × 256².
function levels(bins: Uint32Array, count: number, minimum: number) {
  const weights = new Uint32Array(257);
  const sums = new Uint32Array(257);

  for (let i = 0; i < 256; i++) {
    weights[i + 1] = weights[i] + bins[i];
    sums[i + 1] = sums[i] + bins[i] * i;
  }

  const splits: Uint16Array[] = [];
  let previous = new Float64Array(257).fill(-Infinity);
  let best: number[] = [];

  previous[0] = 0;

  for (let k = 1; k <= count; k++) {
    const score = new Float64Array(257).fill(-Infinity);
    const split = new Uint16Array(257);

    for (let start = 0; start < 256; start++) {
      if (!Number.isFinite(previous[start]) || (start > 0 && !bins[start])) continue;

      for (let end = start + 1; end <= 256; end++) {
        const weight = weights[end] - weights[start];

        if (weight < minimum) continue;

        const value = previous[start] + (sums[end] - sums[start]) ** 2 / weight;

        if (value > score[end]) {
          score[end] = value;
          split[end] = start;
        }
      }
    }

    if (!Number.isFinite(score[256])) break;

    splits.push(split);
    previous = score;

    const means: number[] = [];
    let end = 256;

    for (let j = k - 1; j >= 0; j--) {
      const start = splits[j][end];

      means.push((sums[end] - sums[start]) / (weights[end] - weights[start]));
      end = start;
    }

    // Ignore classes that only split compression noise in one flat colour.
    if (means.every((v, i) => !i || means[i - 1] - v >= 8)) best = means;
  }

  return best;
}

interface Plane {
  field?: Uint8Array;
  pixels: Uint8Array;
}

// Preserve the focal silhouette when a maker chooses fewer sheets.
export const sceneOrder = [[], [], [3], [1, 3], [0, 2, 3], [0, 1, 3, 4], [0, 1, 2, 3, 4]];

// A flat poster can use the same ink for a distant subject and a large
// foreground shape. Only separate complete shapes already rooted at the rim.
function separateForeground(plane: Plane, width: number): Plane | undefined {
  const { pixels } = plane;
  const seen = new Uint8Array(pixels.length);
  const queue = new Int32Array(pixels.length);
  let candidates = 0;
  let front: Int32Array | undefined;
  let lowest = 0;

  for (let start = 0; start < pixels.length; start++) {
    if (!pixels[start] || seen[start]) continue;

    let size = 0;
    let sum = 0;
    let rim = false;
    const visit = (i: number) => {
      if (pixels[i] && !seen[i]) {
        queue[size++] = i;
        seen[i] = 1;
      }
    };

    visit(start);
    for (let j = 0; j < size; j++) {
      const i = queue[j];
      const x = i % width;

      sum += Math.floor(i / width);

      if (!x || x === width - 1 || i < width || i + width >= pixels.length) rim = true;

      if (x > 0) visit(i - 1);

      if (x < width - 1) visit(i + 1);

      if (i >= width) visit(i - width);

      if (i + width < pixels.length) visit(i + width);
    }

    if (rim && size >= pixels.length * 0.04) {
      candidates++;

      if (sum / size > lowest) {
        front = queue.slice(0, size);
        lowest = sum / size;
      }
    }
  }

  if (!front || candidates < 2) return;

  const foreground = new Uint8Array(pixels.length);

  for (const i of front) {
    pixels[i] = 0;
    foreground[i] = 1;
  }

  return { field: plane.field, pixels: foreground };
}

export function* cutPlanes(
  raster: Raster,
  count: number,
  invert: boolean,
  shift: number,
  radius: number,
  refine = false,
): Generator<Plane> {
  if (!raster.adaptive) {
    const { planes } = raster;

    if (!invert && shift === 0 && planes?.length === 5 && planes.every((p) => p.length === raster.pixels.length)) {
      for (const index of sceneOrder[count]) {
        const pixels = planes[index].map((v) => (v ? 0 : 255));
        const field = soften({ ...raster, pixels }, radius);

        yield { field, pixels: field.map((v) => Number(v < 128)) };
      }

      return;
    }

    // Split the designed planes first. Blurring all greys together would
    // introduce false coloured bands around trees against a bright sky.
    for (let i = 1; i < count; i++) {
      const threshold = 255 * (1 - i / count) + shift;
      const pixels = raster.pixels.map((v) => ((invert ? 255 - v : v) < threshold ? 0 : 255));
      const field = soften({ ...raster, pixels }, radius);

      yield { field, pixels: field.map((v) => Number(v < 128)) };
    }

    return;
  }

  const pixels = invert ? raster.pixels.map((v) => 255 - v) : raster.pixels;
  const { all, bins } = histogram({ ...raster, pixels });
  // Ignore very small tonal classes, except for a lone design on a large
  // blank background. Allow that to form one silhouette, subject to the same
  // physical area checks as every other cut.
  const minimum = Math.ceil(pixels.length * (refine ? 0.015 : 0.004));
  const palette = levels(bins, count, minimum);
  const means = palette.length > 1 ? palette : levels(all, 2, Math.min(4, minimum));
  const cuts: Plane[] = [];

  for (let i = 1; i < means.length; i++) {
    const gap = means[i - 1] - means[i];
    const threshold = means[i] + gap / 2 + shift * Math.min(1, gap / 100);
    // Smooth each cut independently. Clipping the contrast around the split
    // prevents bright sky from shifting an edge through several depth planes.
    const coverage = pixels.map((v) => Math.max(0, Math.min(255, Math.round(127.5 + (255 * (v - threshold)) / gap))));
    const field = soften({ ...raster, pixels: coverage }, radius);

    const mask = field.map((v) => Number(v < 128));
    const previous = cuts.at(-1);

    // Slightly different greys along an edge should not cost a whole sheet.
    if (refine && previous) {
      let changed = 0;

      for (let k = 0; k < mask.length; k++) if (mask[k] !== previous.pixels[k]) changed++;

      if (changed < pixels.length * 0.04) continue;
    }

    cuts.push({ field, pixels: mask });
  }

  if (refine && cuts.length >= 2 && cuts.length < count - 1) {
    const extra = separateForeground(cuts[cuts.length - 1], raster.width);

    if (extra) cuts.push(extra);
  }

  yield* cuts;
}
