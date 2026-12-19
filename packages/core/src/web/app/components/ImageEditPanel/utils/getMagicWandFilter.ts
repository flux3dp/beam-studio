interface Point {
  x: number;
  y: number;
}

interface WandSelection {
  // Region IDs change with tolerance. Retain the original excluded pixels separately so a
  // mark stays protected even if it splits, merges or temporarily has no matching pixels.
  excluded: Set<number>;
  exclusionMask?: Uint8Array;
  hasOtherColors: boolean;
  labels: Int32Array;
  regions: number;
  sample: number;
  source: ImageData;
  tolerance: number;
}

export interface WandPreview {
  all: boolean;
  selection?: WandSelection;
}

const samplePixel = ({ data, height, width }: ImageData, { x, y }: Point) => {
  if (x < 0 || y < 0 || x >= width || y >= height) return null;

  const pixel = Math.floor(y) * width + Math.floor(x);

  return data[pixel * 4 + 3] ? pixel : null;
};

// Mark candidates before filling. Canvas ImageData already contains unpremultiplied RGB.
const markMatches = (source: ImageData, sample: number, tolerance: number, labels: Int8Array | Int32Array) => {
  const { data } = source;
  const offset = sample * 4;
  const limit = tolerance * tolerance;
  let hasOtherColors = false;

  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;

    const r = data[i] - data[offset];
    const g = data[i + 1] - data[offset + 1];
    const b = data[i + 2] - data[offset + 2];

    if (r * r + g * g + b * b <= limit) labels[i / 4] = -1;
    else hasOtherColors = true;
  }

  return hasOtherColors;
};

// Flood horizontal runs, queuing one seed per overlapping run above and below.
// This keeps the stack small even for a large solid background.
const fillRegion = (labels: Int8Array | Int32Array, width: number, seed: number, region: number) => {
  const stack = [seed];

  while (stack.length) {
    let pixel = stack.pop()!;

    if (labels[pixel] !== -1) continue;

    const start = pixel - (pixel % width);
    const end = start + width;

    while (pixel > start && labels[pixel - 1] === -1) pixel--;

    let above = false;
    let below = false;

    for (; pixel < end && labels[pixel] === -1; pixel++) {
      labels[pixel] = region;

      const nextAbove = labels[pixel - width] === -1;
      const nextBelow = labels[pixel + width] === -1;

      if (nextAbove && !above) stack.push(pixel - width);

      if (nextBelow && !below) stack.push(pixel + width);

      above = nextAbove;
      below = nextBelow;
    }
  }
};

const selectRegions = (
  source: ImageData,
  sample: number,
  tolerance: number,
  previous?: WandSelection,
): WandSelection => {
  const { height, width } = source;
  const labels = new Int32Array(width * height);
  const hasOtherColors = markMatches(source, sample, tolerance, labels);
  let regions = 0;

  for (let pixel = 0; pixel < labels.length; pixel++) {
    if (labels[pixel] === -1) fillRegion(labels, width, pixel, ++regions);
  }

  const excluded = new Set<number>();
  const exclusionMask = previous?.exclusionMask;

  if (exclusionMask) {
    for (let i = 0; i < labels.length; i++) {
      if (labels[i] && exclusionMask[i >> 3] & (1 << i % 8)) excluded.add(labels[i]);
    }
  }

  return { excluded, exclusionMask, hasOtherColors, labels, regions, sample, source, tolerance };
};

export const updateWandTolerance = (selection: WandSelection, tolerance: number): WandSelection =>
  selectRegions(selection.source, selection.sample, tolerance, selection);

export const sampleWand = (source: ImageData, point: Point, tolerance: number, { all, selection }: WandPreview) => {
  const pixel = samplePixel(source, point);

  if (pixel === null) return null;

  if (selection && selection.source === source && selection.tolerance === tolerance) {
    const region = selection.labels[pixel];

    if (region && (all || region === selection.labels[selection.sample])) {
      const { labels } = selection;
      const excluded = new Set(selection.excluded);
      const include = excluded.delete(region);
      const exclusionMask = selection.exclusionMask?.slice() ?? new Uint8Array(Math.ceil(labels.length / 8));

      if (!include) excluded.add(region);

      for (let i = 0; i < labels.length; i++) {
        if (labels[i] !== region) continue;

        const bit = 1 << i % 8;

        if (include) exclusionMask[i >> 3] &= ~bit;
        else exclusionMask[i >> 3] |= bit;
      }

      return { all, selection: { ...selection, excluded, exclusionMask } };
    }
  }

  return { all, selection: selectRegions(source, pixel, tolerance) };
};

export const wandSummary = ({ all, selection }: WandPreview) => {
  if (!selection) return { count: 0, wouldClear: false };

  const { excluded, hasOtherColors, labels, regions, sample } = selection;
  const count = all ? regions - excluded.size : Number(!excluded.has(labels[sample]));

  return { count, wouldClear: !hasOtherColors && count === regions };
};

const selectedRegion = (selection: WandSelection, all: boolean) => {
  const { excluded, labels, sample } = selection;
  const adjacent = labels[sample];

  return (region: number) => region > 0 && (all || region === adjacent) && !excluded.has(region);
};

// History retains only the packed mask, never the preview, labels or source image.
const maskFilter =
  (mask: Uint8Array) =>
  ({ data }: ImageData) => {
    for (let i = 0; i < mask.length; i++) {
      let bits = mask[i];

      for (let bit = 0; bits; bit++, bits >>= 1) {
        if (bits & 1) data[(i * 8 + bit) * 4 + 3] = 0;
      }
    }
  };

const packFilter = (labels: Int8Array | Int32Array, selected: (label: number) => boolean) => {
  const mask = new Uint8Array(Math.ceil(labels.length / 8));

  for (let pixel = 0; pixel < labels.length; pixel++) {
    if (selected(labels[pixel])) mask[pixel >> 3] |= 1 << pixel % 8;
  }

  return maskFilter(mask);
};

export const getMagicWandFilter = (
  source: ImageData,
  { tolerance, x, y }: Point & { tolerance: number },
  onWouldClear?: () => void,
) => {
  const sample = samplePixel(source, { x, y });

  if (sample === null) return null;

  const labels = new Int8Array(source.width * source.height);

  const hasOtherColors = markMatches(source, sample, tolerance, labels);

  fillRegion(labels, source.width, sample, 1);

  // Only unmatched colors or disconnected runs can survive a direct click.
  // Reuse the flood labels rather than creating a full preview selection.
  if (!hasOtherColors && !labels.includes(-1)) {
    onWouldClear?.();

    return null;
  }

  return packFilter(labels, (label) => label === 1);
};

export const getPreviewFilter = (preview: WandPreview) => {
  const { count, wouldClear } = wandSummary(preview);
  const { all, selection } = preview;

  if (!selection || !count || wouldClear) return null;

  return packFilter(selection.labels, selectedRegion(selection, all));
};

export const getWandOverlay = (selection: WandSelection, all: boolean) => {
  const { labels, source } = selection;
  const { height, width } = source;
  const overlay = new ImageData(width, height);
  const { data } = overlay;
  const selected = selectedRegion(selection, all);

  for (let i = 0; i < labels.length; i++) {
    const region = labels[i];

    if (!selected(region)) continue;

    const x = i % width;
    const edge =
      x === 0 ||
      x === width - 1 ||
      labels[i - 1] !== region ||
      labels[i + 1] !== region ||
      labels[i - width] !== region ||
      labels[i + width] !== region;

    if (edge) {
      // A dashed black and white outline stays visible on both dark and pink artwork.
      const color = (x + Math.floor(i / width)) % 8 < 4 ? 255 : 0;

      data[i * 4] = color;
      data[i * 4 + 1] = color;
      data[i * 4 + 2] = color;
      data[i * 4 + 3] = 255;
    } else {
      data[i * 4] = 255;
      data[i * 4 + 1] = 42;
      data[i * 4 + 2] = 116;
      data[i * 4 + 3] = 110;
    }
  }

  return overlay;
};
