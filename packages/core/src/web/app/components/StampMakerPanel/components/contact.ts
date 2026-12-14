import type { StampRaster } from '../raster';

/**
 * Area average on shrinking axes, nearest pixel centre on expanding axes.
 * Use integer overlap units. On the reduced x axis a source pixel spans cols units, an output pixel sourceWidth.
 * Keep only two scanlines and expand after reduction, even for very uneven physical pixel pitches.
 */
export function sampleContact(
  { contact, pixels: { height: sourceHeight, width: sourceWidth } }: Pick<StampRaster, 'contact' | 'pixels'>,
  width: number,
  height: number,
) {
  const output = new Uint8ClampedArray(width * height);
  const cols = Math.min(width, sourceWidth);
  const rows = Math.min(height, sourceHeight);
  const line = new Float64Array(cols);
  const total = new Float64Array(cols);
  const area = (cols === sourceWidth ? 1 : sourceWidth) * sourceHeight;
  // Precompute the integer source boundaries and leftover weights for each column.
  const edge = new Uint32Array(cols + 1);
  const fraction = new Uint32Array(cols + 1);

  for (let x = 0; x <= cols; x++) {
    edge[x] = Math.floor((x * sourceWidth) / cols);
    fraction[x] = (x * sourceWidth) % cols;
  }

  let lastRow = -1;
  let lastSource = -1;

  for (let y = 0; y < height; y++) {
    const row = rows === height ? y : Math.floor(((y + 0.5) * rows) / height);

    if (row === lastRow) {
      output.copyWithin(y * width, (y - 1) * width, y * width);
      continue;
    }

    lastRow = row;

    const top = row * sourceHeight;
    const bottom = top + sourceHeight;

    total.fill(0);
    for (let sy = Math.floor(top / rows); sy * rows < bottom; sy++) {
      const weight = Math.min(bottom, (sy + 1) * rows) - Math.max(top, sy * rows);
      const start = sy * sourceWidth;

      if (cols === sourceWidth) {
        for (let x = 0; x < cols; x++) total[x] += contact[start + x] * weight;
      } else {
        // Boundary rows can contribute to two adjacent output rows.
        if (sy !== lastSource) {
          lastSource = sy;
          for (let x = 0; x < cols; x++) {
            const first = start + edge[x];
            const end = start + edge[x + 1];
            let sum = contact[first] * (cols - fraction[x]);

            for (let i = first + 1; i < end; i++) sum += contact[i] * cols;

            if (fraction[x + 1]) sum += contact[end] * fraction[x + 1];

            line[x] = sum;
          }
        }

        for (let x = 0; x < cols; x++) total[x] += line[x] * weight;
      }
    }

    for (let x = 0; x < width; x++) {
      const col = cols === width ? x : Math.floor(((x + 0.5) * cols) / width);

      output[y * width + x] = total[col] / area;
    }
  }

  return output;
}
