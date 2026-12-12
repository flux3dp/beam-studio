import type { Raster } from './contours';

// Binary opening by a disk. Each row of the disk is a single interval.
// Run lengths test whether it fits and interval endpoints record its coverage,
// so cost scales with the diameter rather than the area of the disk.
function open(source: Uint8Array, width: number, diameter: number, value: number): Uint8Array {
  const runs = new Uint16Array(source.length);
  const coverage = new Int32Array(source.length + 1);
  const result = new Uint8Array(source.length);
  const height = source.length / width;
  const radius = diameter / 2;
  const inset = Uint16Array.from({ length: diameter }, (_, y) => {
    const dy = y + 0.5 - radius;

    return Math.ceil(radius - 0.5 - Math.sqrt(radius * radius - dy * dy));
  });

  for (let i = 0; i < source.length; i++) {
    if (source[i] === value) runs[i] = i % width ? runs[i - 1] + 1 : 1;
  }

  // Extend edge samples just far enough for a disk to cover a canvas corner.
  // Otherwise the four corners of an empty mask would turn into material.
  const margin = inset[0];

  for (let y = -margin; y <= height - diameter + margin; y++) {
    const first = Math.max(0, -y);
    const end = Math.min(diameter, height - y);

    for (let x = -margin; x <= width - diameter + margin; x++) {
      const start = y * width + x;
      let row = first;

      while (row < end) {
        const left = Math.max(-x, inset[row]);
        const right = Math.min(width - x, diameter - inset[row]);

        if (runs[start + row * width + right - 1] < right - left) break;

        row++;
      }

      if (row !== end) continue;

      for (let j = first; j < end; j++) {
        const left = start + j * width;

        coverage[left + Math.max(-x, inset[j])]++;
        coverage[left + Math.min(width - x, diameter - inset[j])]--;
      }
    }
  }

  let active = 0;

  for (let i = 0; i < result.length; i++) {
    active += coverage[i];
    result[i] = active > 0 ? value : 1 - value;
  }

  return result;
}

// A thin spur can be trimmed but an existing support between sizeable pieces
// should not be cut away and replaced by a new straight bridge. Label surviving
// components first, then restore removed regions joining distinct components.
function preserveSupports(source: Uint8Array, kept: Uint8Array, width: number) {
  const labels = new Int32Array(source.length);
  const queue = new Int32Array(source.length);

  for (const phase of [1, 0]) {
    for (let start = 0; start < source.length; start++) {
      if (!source[start] || labels[start] || kept[start] !== phase) continue;

      let size = 0;
      let touchesRim = false;
      let neighbour = 0;
      let joins = false;
      const visit = (i: number) => {
        if (!source[i]) return;

        if (kept[i] === phase) {
          if (!labels[i]) {
            labels[i] = start + 1;
            queue[size++] = i;
          }
        } else if (!phase) {
          if (neighbour && neighbour !== labels[i]) joins = true;

          neighbour = labels[i];
        }
      };

      visit(start);
      for (let j = 0; j < size; j++) {
        const i = queue[j];
        const x = i % width;

        if (!x || x === width - 1 || i < width || i + width >= source.length) touchesRim = true;

        if (x > 0) visit(i - 1);

        if (x + 1 < width) visit(i + 1);

        if (i >= width) visit(i - width);

        if (i + width < source.length) visit(i + width);
      }

      if (phase && touchesRim) {
        // Negative labels distinguish pieces that already reach the frame.
        for (let j = 0; j < size; j++) labels[queue[j]] = -(start + 1);
      } else if (!phase && (joins || (touchesRim && neighbour > 0))) {
        for (let j = 0; j < size; j++) kept[queue[j]] = 1;
      }
    }
  }
}

/** Remove sub-resolution slivers in place, returning the number of changed pixels. */
export function cleanup(mask: Raster, mmPerPixel: number, detailMm: number): number {
  const { height, pixels, width } = mask;
  const shortSide = Math.min(width, height);

  if (!(detailMm > 0 && mmPerPixel > 0) || shortSide < 8 || !Number.isFinite(detailMm)) return 0;

  // Clamp oversized requests on tiny panels to avoid wiping out the whole design.
  const diameter = Math.min(Math.ceil(detailMm / mmPerPixel - 1e-6), Math.floor(shortSide / 4));

  if (diameter < 2) return 0;

  const material = open(pixels, width, diameter, 1);

  preserveSupports(pixels, material, width);

  const cleaned = open(material, width, diameter, 0);
  let changed = 0;

  for (let i = 0; i < pixels.length; i++) {
    if (pixels[i] !== cleaned[i]) changed++;
  }

  pixels.set(cleaned);

  return changed;
}
