import type { Engine } from '@core/helpers/swiftray-editor/engine';

import { sampleContact } from './components/contact';
import type { StampOptions } from './store/types';

export type Size = { height: number; width: number };

interface Source {
  mm: Size;
  pixels: Size;
  rgba: Uint8ClampedArray;
}

export interface StampRaster {
  blank: boolean;
  contact: Uint8ClampedArray;
  gray: Uint8ClampedArray;
  inkSize?: Size;
  mm: Size;
  padding: { x: number; y: number };
  pixels: Size;
}

// A 16 MP distance pass needs up to 64 MiB of scratch space, in addition to the source and preview.
const MAX_SIDE = 16384;
const MAX_AREA = 16777216;

function fits({ height, width }: Size): boolean {
  return width <= MAX_SIDE && height <= MAX_SIDE && width * height <= MAX_AREA;
}

// Only the sampling grid changes. Document dimensions and the local transform are independent.
export function fitRaster({ height, width }: Size): Size {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height), Math.sqrt(MAX_AREA / (width * height)));
  const pixels = { height: Math.max(1, Math.floor(height * scale)), width: Math.max(1, Math.floor(width * scale)) };

  if (!(width > 0 && height > 0)) throw new RangeError('Invalid stamp size');

  assertRasterSize(pixels);

  return pixels;
}

export function assertRasterSize({ height, width }: Size): void {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || !fits({ height, width })) {
    throw new RangeError('Invalid stamp raster size');
  }
}

// Reserve enough whole pixels for the widest possible border on each side.
// Integer rounding for the shoulder, clearance and inked border happens separately.
export function fitWithPadding({ mm, pixels }: Pick<Source, 'mm' | 'pixels'>, options: StampOptions) {
  const extent = (count: number, length: number) => {
    const step = length / count;
    const extra = Math.ceil(options.bevelRadius / step - EPSILON) + Math.ceil(options.margin / step - EPSILON);
    const border = Math.ceil((options.paddingWidth ?? 0) / step - EPSILON);
    const growth = Math.floor(Math.max(0, options.widening) / step + EPSILON);

    return count + 2 * Math.max(growth + extra, border + (options.paddingInk ? extra : 0));
  };
  const allowed = ({ height, width }: Size) =>
    fits({ height: extent(height, mm.height), width: extent(width, mm.width) });

  assertRasterSize(pixels);

  if (allowed(pixels)) return pixels;

  const longest = Math.max(pixels.width, pixels.height);
  const scaled = (side: number) => ({
    height: Math.max(1, Math.round((side * pixels.height) / longest)),
    width: Math.max(1, Math.round((side * pixels.width) / longest)),
  });
  let low = 1;
  let high = longest;

  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);

    if (allowed(scaled(mid))) low = mid;
    else high = mid;
  }

  if (!allowed(scaled(low))) throw new RangeError('Invalid physical stamp dimensions');

  return scaled(low);
}

/** Cache only opaque luminance in the worker. The transferred RGBA buffer can be released. */
export function compactSource({ mm, pixels, rgba }: Source) {
  assertRasterSize(pixels);

  if (rgba.length !== pixels.width * pixels.height * 4) throw new RangeError('Invalid stamp buffer');

  const gray = new Uint8ClampedArray(rgba.length / 4);

  for (let i = 0; i < rgba.length; i += 4) {
    const luminance = (299 * rgba[i] + 587 * rgba[i + 1] + 114 * rgba[i + 2]) / 1000;

    gray[i / 4] = Math.round(255 - ((255 - luminance) * rgba[i + 3]) / 255);
  }

  return { gray, mm, pixels };
}

type CompactSource = ReturnType<typeof compactSource>;

function prepare({ gray, pixels }: CompactSource, target: Size, options: StampOptions) {
  const tones =
    pixels === target ? gray.slice() : sampleContact({ contact: gray, pixels }, target.width, target.height);

  for (let i = 0; i < tones.length; i++) {
    const value = options.binary ? (tones[i] < options.threshold ? 0 : 255) : tones[i];

    tones[i] = options.inverted ? 255 - value : value;
  }

  return tones;
}

/**
 * Exact Euclidean distance in mm, linear in the number of pixels. First find the nearest site within
 * each row. At a given column each occupied row contributes a parabola of squared distance vs. y.
 * Keep only those that form the lower envelope, with the y at which each one becomes the closest.
 * Resolve ties using a consistent order and skip empty rows to avoid Infinity - Infinity.
 */
function visitDistances(
  gray: Uint8ClampedArray,
  { height, width }: Size,
  pitch: Size,
  toHigh: boolean,
  visit: (index: number, nearest: number, squared: number) => void,
) {
  const sites = new Int32Array(gray.length);
  const dx2 = pitch.width ** 2;
  const dy2 = pitch.height ** 2;

  for (let start = 0; start < gray.length; start += width) {
    let left = -1;
    let right = -1;

    for (let i = start; i < start + width; i++) {
      if (gray[i] >= 128 === toHigh) left = i;

      sites[i] = left;
    }

    for (let i = start + width - 1; i >= start; i--) {
      if (sites[i] === i) right = i;

      if (right >= 0 && (sites[i] < 0 || right - i < i - sites[i])) sites[i] = right;
    }
  }

  const rows = new Int32Array(height);
  const starts = new Float64Array(height);
  const costs = new Float64Array(height);

  for (let x = 0; x < width; x++) {
    let last = -1;

    for (let y = 0; y < height; y++) {
      const i = y * width + x;

      if (sites[i] < 0) continue;

      const cost = (i - sites[i]) ** 2 * dx2;
      let start = -Infinity;

      while (last >= 0) {
        const prev = rows[last];

        start = (y + prev) / 2 + (cost - costs[last]) / (2 * dy2 * (y - prev));

        if (start > starts[last]) break;

        last--;
      }

      last++;
      rows[last] = y;
      costs[last] = cost;
      starts[last] = last === 0 ? -Infinity : start;
    }

    let k = 0;

    for (let y = 0; y < height; y++) {
      const i = y * width + x;

      if (sites[i] === i) continue;

      if (last < 0) {
        visit(i, -1, Infinity);
        continue;
      }

      while (k < last && starts[k + 1] < y) k++;
      visit(i, sites[rows[k] * width + x], costs[k] + (y - rows[k]) ** 2 * dy2);
    }
  }
}

// Avoid rounding a nominal 5 px margin up to 6 after a rotated CTM or a decimal mm conversion.
const EPSILON = 1e-9;

function paddingFor(gray: Uint8ClampedArray, { height, width }: Size, pitch: Size, options: StampOptions) {
  let spareX = Infinity;
  let spareY = Infinity;
  let clearX = Infinity;
  let clearY = Infinity;

  for (let i = 0; i < gray.length; i++) {
    if (gray[i] === 0) continue;

    const x = i % width;
    const y = Math.floor(i / width);
    const side = Math.min(x, width - 1 - x);
    const end = Math.min(y, height - 1 - y);

    // Low grayscale relief takes no ink, but it is not a cleared margin either.
    clearX = Math.min(clearX, side);
    clearY = Math.min(clearY, end);

    if (gray[i] >= 128) {
      spareX = Math.min(spareX, side);
      spareY = Math.min(spareY, end);
    }
  }

  if (spareX === Infinity) return { x: 0, y: 0 };

  const allowance = (step: number, spare: number, clear: number) => {
    const addedContact = Math.floor(Math.max(0, options.widening) / step + EPSILON);
    // A partially sloped pixel cannot also count toward the requested flat margin.
    const shoulder = Math.ceil(options.bevelRadius / step - EPSILON);
    const margin = Math.ceil(options.margin / step - EPSILON);

    return Math.max(0, addedContact + shoulder + margin - spare, margin - clear);
  };

  return { x: allowance(pitch.width, spareX, clearX), y: allowance(pitch.height, spareY, clearY) };
}

function erode(gray: Uint8ClampedArray, pixels: Size, pitch: Size, amount: number) {
  const { height, width } = pixels;
  const limit = amount ** 2 * (1 + EPSILON);

  visitDistances(gray, pixels, pitch, false, (i, _, squared) => {
    const x = i % width;
    const y = Math.floor(i / width);
    // Outside the original crop is cleared too, even when an entire row touches the edge.
    const outside = Math.min(Math.min(x + 1, width - x) * pitch.width, Math.min(y + 1, height - y) * pitch.height);

    if (squared <= limit || outside ** 2 <= limit) gray[i] = 0;
  });
}

function addShoulder(gray: Uint8ClampedArray, pixels: Size, pitch: Size, { bevelRadius, profile }: StampOptions) {
  const limit = (bevelRadius + Math.max(pitch.width, pitch.height)) ** 2;
  const shape = {
    broad: (t: number) => 1 - (1 - t) ** 2,
    linear: (t: number) => t,
    steep: (t: number) => t * t,
  }[profile];

  visitDistances(gray, pixels, pitch, true, (i, site, squared) => {
    if (site < 0 || squared >= limit) return;

    // Sample the slope from the contact edge, with partial coverage for a subpixel shoulder.
    const dx = (i % pixels.width) - (site % pixels.width);
    const dy = Math.floor(i / pixels.width) - Math.floor(site / pixels.width);
    const distance = Math.sqrt(squared);
    const step = distance / Math.sqrt(dx * dx + dy * dy);
    const start = distance - step;

    if (start >= bevelRadius) return;

    const span = Math.min(step, bevelRadius - start);
    const t = 1 - (start + span / 2) / bevelRadius;

    gray[i] = Math.max(gray[i], Math.min(254, gray[site] * shape(t) * (span / step)));
  });
}

function tryBevel(
  engine: Engine,
  gray: Uint8ClampedArray,
  pixels: Size,
  pitch: Size,
  { bevelRadius, profile }: StampOptions,
): boolean {
  try {
    const ptr = engine.stampInput(pixels.width, pixels.height);

    if (!ptr) return false;

    const input = new Uint8Array(engine.memory.buffer, ptr, gray.length);
    const shape = { broad: 1, linear: 0, steep: 2 }[profile];

    input.set(gray);

    if (engine.stampBevel(pitch.width, pitch.height, bevelRadius, shape) !== 0) return false;

    gray.set(input);

    return true;
  } catch {
    // Only copy completed results back. A failed module leaves the JS input intact.
    return false;
  }
}

// User padding extends the source on every side, even if it already includes
// whitespace. The minimum clear margin around the bevel is calculated later.
function extend(gray: Uint8ClampedArray, original: Size, x: number, y: number) {
  const pixels = { height: original.height + 2 * y, width: original.width + 2 * x };

  assertRasterSize(pixels);

  if (!x && !y) return { data: gray, pixels };

  const data = new Uint8ClampedArray(pixels.width * pixels.height);

  for (let row = 0; row < original.height; row++) {
    const start = row * original.width;

    data.set(gray.subarray(start, start + original.width), (row + y) * pixels.width + x);
  }

  return { data, pixels };
}

export function renderStamp(source: CompactSource | Source, options: StampOptions, engine?: Engine): StampRaster {
  const { mm } = source;

  if (
    !(mm.width > 0 && mm.height > 0 && Number.isFinite(mm.width + mm.height)) ||
    !(options.threshold >= 1 && options.threshold <= 255) ||
    !(options.bevelRadius >= 0 && options.margin >= 0 && Number.isFinite(options.bevelRadius + options.margin)) ||
    !Number.isFinite(options.widening)
  ) {
    throw new RangeError('Invalid stamp source or settings');
  }

  const width = options.paddingWidth ?? 0;

  if (!Number.isFinite(width) || width < 0) throw new RangeError('Invalid stamp padding');

  const original = fitWithPadding(source, options);
  const pitch = { height: mm.height / original.height, width: mm.width / original.width };
  const prepared = prepare('rgba' in source ? compactSource(source) : source, original, options);
  const uniform = prepared.every((tone) => tone === prepared[0]);

  if (options.widening < 0) erode(prepared, original, pitch, -options.widening);

  const xPad = Math.ceil(width / pitch.width - EPSILON);
  const yPad = Math.ceil(width / pitch.height - EPSILON);
  const needed = paddingFor(prepared, original, pitch, options);
  const external = (step: number) =>
    options.paddingInk && width > 0
      ? Math.ceil(options.bevelRadius / step - EPSILON) + Math.ceil(options.margin / step - EPSILON)
      : 0;
  const padding = {
    x: Math.max(needed.x, xPad + external(pitch.width)),
    y: Math.max(needed.y, yPad + external(pitch.height)),
  };
  const { data: gray, pixels } = extend(prepared, original, padding.x, padding.y);

  if (options.widening > 0) {
    const limit = options.widening ** 2 * (1 + EPSILON);

    visitDistances(gray, pixels, pitch, true, (i, site, squared) => {
      if (squared <= limit) gray[i] = gray[site];
    });
  }

  // Adjust the artwork stroke independently. An inked border keeps its chosen
  // width and cannot bleed inward or make an empty source appear printable.
  if (options.paddingInk && (xPad || yPad)) {
    const left = padding.x - xPad;
    const right = padding.x + original.width;

    for (let row = padding.y - yPad; row < padding.y + original.height + yPad; row++) {
      const start = row * pixels.width;

      if (row < padding.y || row >= padding.y + original.height) {
        gray.fill(255, start + left, start + right + xPad);
      } else {
        gray.fill(255, start + left, start + padding.x);
        gray.fill(255, start + right, start + right + xPad);
      }
    }
  }

  // Proof the original artwork before generating slopes. Added black padding must not hide a blank design.
  const contact = new Uint8ClampedArray(gray.length);
  let left = pixels.width;
  let right = -1;
  let top = pixels.height;
  let bottom = -1;
  let min = 255;
  let max = 0;

  for (let y = 0; y < pixels.height; y++) {
    for (let x = 0; x < pixels.width; x++) {
      const i = y * pixels.width + x;

      contact[i] = Math.max(0, (gray[i] - 127) * (255 / 128));

      if (contact[i]) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = y;
      }

      if (x < padding.x || y < padding.y || x >= pixels.width - padding.x || y >= pixels.height - padding.y) continue;

      min = Math.min(min, contact[i]);
      max = Math.max(max, contact[i]);
    }
  }

  if (options.bevelRadius > 0 && max > 0 && !(engine && tryBevel(engine, gray, pixels, pitch, options))) {
    addShoulder(gray, pixels, pitch, options);
  }

  // Reflect the finished channels so even a tie between two different gray levels reflects exactly.
  if (options.horizontalFlip) {
    for (let start = 0; start < gray.length; start += pixels.width) {
      gray.subarray(start, start + pixels.width).reverse();
      contact.subarray(start, start + pixels.width).reverse();
    }
  }

  const blank = uniform || min === max;

  return {
    blank,
    contact,
    gray,
    inkSize: blank ? undefined : { height: (bottom - top + 1) * pitch.height, width: (right - left + 1) * pitch.width },
    mm: { height: mm.height + 2 * padding.y * pitch.height, width: mm.width + 2 * padding.x * pitch.width },
    padding,
    pixels,
  };
}

/** Apply in the original local axes. Equal padding on either side keeps the rotation pivot stationary. */
export function placement(
  image: SVGImageElement,
  { padding, pixels }: Pick<StampRaster, 'padding' | 'pixels'>,
): Record<string, number> {
  if (!padding.x && !padding.y) return {};

  const read = (name: string) => Number.parseFloat(image.getAttribute(name) ?? '0');
  const width = read('width');
  const height = read('height');
  const dx = (padding.x * width) / (pixels.width - 2 * padding.x);
  const dy = (padding.y * height) / (pixels.height - 2 * padding.y);
  const changes = { height: height + 2 * dy, width: width + 2 * dx, x: read('x') - dx, y: read('y') - dy };

  if (!(width > 0 && height > 0) || !Object.values(changes).every(Number.isFinite)) {
    throw new RangeError('Invalid stamp placement');
  }

  return changes;
}
