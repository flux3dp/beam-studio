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
export function assertRasterSize({ height, width }: Size): void {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > 16384 ||
    height > 16384 ||
    width * height > 16777216
  ) {
    throw new RangeError('Invalid stamp raster size');
  }
}

function prepare({ rgba }: Source, options: StampOptions) {
  const gray = new Uint8ClampedArray(rgba.length / 4);

  for (let i = 0; i < rgba.length; i += 4) {
    const luminance = (299 * rgba[i] + 587 * rgba[i + 1] + 114 * rgba[i + 2]) / 1000;
    const onWhite = Math.round(255 - ((255 - luminance) * rgba[i + 3]) / 255);
    const value = options.binary ? (onWhite < options.threshold ? 0 : 255) : onWhite;

    gray[i / 4] = options.inverted ? 255 - value : value;
  }

  return gray;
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

export function renderStamp(source: Source, options: StampOptions): StampRaster {
  const { mm, pixels: original, rgba } = source;

  assertRasterSize(original);

  const pitch = { height: mm.height / original.height, width: mm.width / original.width };

  if (
    rgba.length !== original.width * original.height * 4 ||
    !(pitch.width > 0 && pitch.height > 0 && Number.isFinite(mm.width + mm.height)) ||
    !(options.threshold >= 1 && options.threshold <= 255) ||
    !(options.bevelRadius >= 0 && options.margin >= 0 && Number.isFinite(options.bevelRadius + options.margin)) ||
    !Number.isFinite(options.widening)
  ) {
    throw new RangeError('Invalid stamp source or settings');
  }

  const prepared = prepare(source, options);
  const uniform = prepared.every((tone) => tone === prepared[0]);

  if (options.widening < 0) erode(prepared, original, pitch, -options.widening);

  const padding = paddingFor(prepared, original, pitch, options);
  const pixels = { height: original.height + 2 * padding.y, width: original.width + 2 * padding.x };

  assertRasterSize(pixels);

  const gray = padding.x || padding.y ? new Uint8ClampedArray(pixels.width * pixels.height) : prepared;

  if (gray !== prepared) {
    for (let y = 0; y < original.height; y++) {
      const start = y * original.width;

      gray.set(prepared.subarray(start, start + original.width), (y + padding.y) * pixels.width + padding.x);
    }
  }

  if (options.widening > 0) {
    const limit = options.widening ** 2 * (1 + EPSILON);

    visitDistances(gray, pixels, pitch, true, (i, site, squared) => {
      if (squared <= limit) gray[i] = gray[site];
    });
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

  if (options.bevelRadius > 0 && max > 0) addShoulder(gray, pixels, pitch, options);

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
export function placement(image: SVGImageElement, { padding, pixels }: StampRaster): Record<string, number> {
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
