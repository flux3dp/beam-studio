import { cross, subtract } from './field';
import type { Box, Field, Point } from './field';

export const MAX_PIXELS = 4096 ** 2;
export const MAX_SIDE = 8192;

export interface Pixels {
  data: Uint8ClampedArray;
  height: number;
  width: number;
}

export function checkSize(w: number, h: number) {
  if (![w, h].every((v) => Number.isInteger(v) && v > 0 && v <= MAX_SIDE) || w * h > MAX_PIXELS) {
    throw new RangeError('Image dimensions');
  }
}

// Interpolate premultiplied colour to avoid a coloured fringe from invisible RGB.
function sample(src: Pixels, u: number, v: number, dest: Uint8ClampedArray, idx: number) {
  const x = Math.min(src.width - 1, Math.max(0, u * src.width - 0.5));
  const y = Math.min(src.height - 1, Math.max(0, v * src.height - 0.5));
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const p = 4 * (x0 + y0 * src.width);
  const q = p + (x0 + 1 < src.width ? 4 : 0);
  const stride = y0 + 1 < src.height ? 4 * src.width : 0;
  const s = src.data;
  const a = (1 - fx) * (1 - fy) * s[p + 3];
  const b = fx * (1 - fy) * s[q + 3];
  const c = (1 - fx) * fy * s[p + stride + 3];
  const d = fx * fy * s[q + stride + 3];
  const alpha = a + b + c + d;

  dest[idx + 3] = alpha;

  if (!alpha) return;

  for (let k = 0; k < 3; k++) {
    dest[idx + k] = (a * s[p + k] + b * s[q + k] + c * s[p + stride + k] + d * s[q + stride + k]) / alpha;
  }
}

interface Vertex extends Point {
  u: number;
  v: number;
}

function drawTriangle(src: Pixels, dst: Pixels, a: Vertex, b: Vertex, c: Vertex) {
  const ab = subtract(b, a);
  const ac = subtract(c, a);
  const det = cross(ab, ac);

  if (!Number.isFinite(det) || Math.abs(det) < 1e-15) throw new RangeError('Collapsed triangle');

  const minX = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x) - 0.5));
  const maxX = Math.min(dst.width - 1, Math.floor(Math.max(a.x, b.x, c.x) - 0.5));
  const minY = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y) - 0.5));
  const maxY = Math.min(dst.height - 1, Math.floor(Math.max(a.y, b.y, c.y) - 0.5));

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dx = x + 0.5 - a.x;
      const dy = y + 0.5 - a.y;
      const s = (dx * ac.y - dy * ac.x) / det;
      const t = (ab.x * dy - ab.y * dx) / det;

      if (s < -1e-9 || t < -1e-9 || s + t > 1 + 1e-9) continue;

      sample(
        src,
        a.u + s * (b.u - a.u) + t * (c.u - a.u),
        a.v + s * (b.v - a.v) + t * (c.v - a.v),
        dst.data,
        4 * (x + y * dst.width),
      );
    }
  }
}

// UV frame gives three corners of the (possibly rotated) image in normalized selection coordinates.
export function resample(
  src: Pixels,
  field: Field,
  frame: Point[],
  density: number,
  progress?: (value: number) => void,
) {
  checkSize(src.width, src.height);

  if (
    src.data.length !== 4 * src.width * src.height ||
    frame.length !== 3 ||
    !Number.isFinite(density) ||
    density <= 0
  ) {
    throw new RangeError('Invalid image');
  }

  const [origin, right, bottom] = frame;
  const du = subtract(right, origin);
  const dv = subtract(bottom, origin);
  const span = Math.abs(du.x) + Math.abs(du.y) + Math.abs(dv.x) + Math.abs(dv.y);
  // Taylor remainder for barycentric interpolation <= H * (cell L1 diameter)^2 / 2.
  const cells = Math.max(8, Math.ceil(span * Math.sqrt((field.second * density) / 0.5)));

  if (!(cells <= 512)) throw new RangeError('Raster mesh complexity');

  const vertices: Vertex[] = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let j = 0; j <= cells; j++) {
    for (let i = 0; i <= cells; i++) {
      const u = i / cells;
      const v = j / cells;
      const p = field.map(origin.x + du.x * u + dv.x * v, origin.y + du.y * u + dv.y * v);

      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
      vertices.push({ ...p, u, v });
    }
  }

  const box: Box = { height: maxY - minY, width: maxX - minX, x: minX, y: minY };
  const scale = Math.min(
    density,
    MAX_SIDE / box.width,
    MAX_SIDE / box.height,
    Math.sqrt(MAX_PIXELS / (box.width * box.height)),
  );
  const width = Math.max(1, Math.floor(box.width * scale + 1e-8));
  const height = Math.max(1, Math.floor(box.height * scale + 1e-8));

  checkSize(width, height);

  const pixels = { data: new Uint8ClampedArray(width * height * 4), height, width };

  for (const p of vertices) {
    p.x = ((p.x - minX) / box.width) * width;
    p.y = ((p.y - minY) / box.height) * height;
  }

  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const k = j * (cells + 1) + i;
      const a = vertices[k];
      const b = vertices[k + 1];
      const c = vertices[k + cells + 1];
      const d = vertices[k + cells + 2];

      drawTriangle(src, pixels, a, b, d);
      drawTriangle(src, pixels, a, d, c);
    }
    progress?.((j + 1) / cells);
  }

  return { box, pixels };
}
