import type { TraceOptions, TraceResult } from '.';

export interface CenterlineSource {
  height: number;
  pixels: ArrayBuffer;
  width: number;
}

// Bound intermediate work independently of final path size. A very noisy mask
// can have millions of edges even if simplification removes most of them.
const MAX_FRONTIER = 2_000_000;
const MAX_STROKES = 25_000;
const MAX_SEGMENTS = 100_000;
const MAX_INSPECTIONS = 64_000_000;
const tooDense = (): never => {
  throw new RangeError('Centerline too dense');
};

const offsets = (s: number) => [-s, 1 - s, 1, s + 1, s, s - 1, -1, -s - 1];

// Clockwise from north. Bit 0 of a pixel denotes ink throughout a thinning
// pass, even when it is already scheduled to be evaluated on the next pass.
const neighbors = (mask: Uint8Array, p: number, s: number) =>
  (mask[p - s] & 1) |
  ((mask[p - s + 1] & 1) << 1) |
  ((mask[p + 1] & 1) << 2) |
  ((mask[p + s + 1] & 1) << 3) |
  ((mask[p + s] & 1) << 4) |
  ((mask[p + s - 1] & 1) << 5) |
  ((mask[p - 1] & 1) << 6) |
  ((mask[p - s - 1] & 1) << 7);

// Guo–Hall two-subiteration thinning. Compute both directional deletion
// predicates for each 3×3 neighborhood once, including the endpoint tests.
const deletion = new Uint8Array(256);
const connections = new Uint8Array(256);
const degree = new Uint8Array(256);

for (let pattern = 0; pattern < 256; pattern += 1) {
  const bits = Array.from({ length: 8 }, (_, i) => (pattern >> i) & 1);
  const [n, ne, e, se, s, sw, w, nw] = bits;
  const transitions = (1 - n) * (ne | e) + (1 - e) * (se | s) + (1 - s) * (sw | w) + (1 - w) * (nw | n);
  const pairs = Math.min((nw | n) + (ne | e) + (se | s) + (sw | w), (n | ne) + (e | se) + (s | sw) + (w | nw));

  // An isolated right-angle bend is already one pixel wide. Removing
  // its corner would turn it into a short diagonal chamfer.
  const corner = n + e + s + w === 2 && !(ne || se || sw || nw);

  if (!corner && transitions === 1 && pairs >= 2 && pairs <= 3) {
    if (!(w && (s || sw || !nw))) deletion[pattern] |= 1;

    if (!(e && (n || ne || !se))) deletion[pattern] |= 2;
  }

  // Suppress diagonal shortcuts when the same two pixels are already
  // joined around a corner. Keep genuine diagonal strokes connected.
  connections[pattern] = pattern;
  for (let i = 1; i < 8; i += 2) {
    if (bits[i - 1] || bits[(i + 1) % 8]) connections[pattern] &= ~(1 << i);
  }

  degree[pattern] = bits.reduce((sum, value) => sum + value, 0);
}

// One white pixel of padding lets lines end at any source edge. Inversion
// precedes compositing so transparency never becomes a dark background.
function thresholdMask({ height, pixels, width }: CenterlineSource, { cutoff, invert, threshold }: TraceOptions) {
  const rgba = new Uint8Array(pixels);
  const stride = width + 2;
  const mask = new Uint8Array(stride * (height + 2));
  let i = 0;

  for (let y = 1; y <= height; y += 1) {
    for (let x = 1; x <= width; x += 1, i += 4) {
      const alpha = rgba[i + 3];

      if (!alpha) continue;

      const gray = 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2];
      const value = Math.round(255 - ((invert ? gray : 255 - gray) * alpha) / 255);

      if (value >= cutoff && value <= threshold) mask[y * stride + x] = 1;
    }
  }

  return mask;
}

// Bounded flood fill. Remove small 8-connected ink components, then fill
// tiny 4-connected pinholes left by antialiased crossings. The outside
// white border is always preserved, even when the image has only one row.
function despeckle(mask: Uint8Array, stride: number, area: number) {
  if (!area) return;

  const queue = new Int32Array(area);

  mask.fill(2, 0, stride);
  mask.fill(2, -stride);
  for (let p = stride; p < mask.length; p += stride) mask[p] = mask[p - 1] = 2;

  for (const color of [1, 0]) {
    const steps = color ? offsets(stride) : [-stride, 1, stride, -1];
    const preserved = color + 2;

    for (let p = stride; p < mask.length - stride; p += 1) {
      if (mask[p] !== color) continue;

      queue[0] = p;
      mask[p] = 4;

      let size = 1;
      let keep = false;

      for (let i = 0; i < size && !keep; i += 1) {
        for (const offset of steps) {
          const q = queue[i] + offset;

          // A neighbor already proven large enough belongs to this component.
          if (mask[q] === preserved || (mask[q] === color && size === area)) {
            keep = true;
            break;
          }

          if (mask[q] !== color) continue;

          mask[q] = 4;
          queue[size++] = q;
        }
      }
      for (let i = 0; i < size; i += 1) mask[queue[i]] = keep ? preserved : 1 - color;
    }
  }

  for (let p = 0; p < mask.length; p += 1) mask[p] &= 1;
}

function thin(mask: Uint8Array, stride: number) {
  const steps = offsets(stride);
  const queue = new Int32Array(Math.min(mask.length, MAX_FRONTIER));
  const remove = new Int32Array(queue.length);
  let count = 0;
  let budget = MAX_INSPECTIONS;

  for (let p = stride; p < mask.length - stride; p += 1) {
    if (!mask[p]) continue;

    if (!deletion[neighbors(mask, p, stride)]) continue;

    if (count >= queue.length) tooDense();

    queue[count++] = p;
  }

  // After synchronous deletion, only neighbors of changed pixels and
  // candidates deferred to the opposite phase need to be inspected.
  for (let phase = 1; count; phase = 3 - phase) {
    let deferred = 0;
    let removed = 0;

    budget -= count;

    if (budget < 0) tooDense();

    for (let i = 0; i < count; i += 1) {
      const p = queue[i];
      const rule = deletion[neighbors(mask, p, stride)];

      if (rule & phase) {
        remove[removed++] = p;
      } else if (rule) {
        mask[p] = 3;
        queue[deferred++] = p;
      }
    }

    for (let i = 0; i < removed; i += 1) mask[remove[i]] = 0;

    count = deferred;
    for (let i = 0; i < removed; i += 1) {
      for (const offset of steps) {
        const q = remove[i] + offset;

        if (mask[q] !== 1) continue;

        if (count >= queue.length) tooDense();

        mask[q] = 3;
        queue[count++] = q;
      }
    }
    for (let i = 0; i < count; i += 1) mask[queue[i]] = 1;
  }
}

// Iterative Douglas–Peucker on source pixel centers. Always split a closed
// stroke at its farthest point. Preserve small loops even at high tolerance.
function simplify(
  line: number[],
  stride: number,
  tolerance: number,
  work: { remaining: number },
  betweenJunctions = false,
): number[] {
  const last = line.length - 1;
  const stack = [last];
  const result = [line[0]];
  let start = 0;

  while (stack.length) {
    const end = stack[stack.length - 1];
    const x = line[start] % stride;
    const y = Math.floor(line[start] / stride);
    const dx = (line[end] % stride) - x;
    const dy = Math.floor(line[end] / stride) - y;
    const length = dx * dx + dy * dy;
    // Two sides of a loop between the same junctions must not simplify
    // into identical straight segments, even at high tolerance.
    const keepBend = betweenJunctions && start === 0 && end === last;
    let max = length && !keepBend ? tolerance * tolerance : 0;
    let split = -1;

    work.remaining -= end - start;

    if (work.remaining < 0) tooDense();

    for (let i = start + 1; i < end; i += 1) {
      const px = (line[i] % stride) - x;
      const py = Math.floor(line[i] / stride) - y;
      const projection = px * dx + py * dy;
      let distance: number;

      if (projection <= 0) distance = px * px + py * py;
      else if (projection >= length) distance = (px - dx) ** 2 + (py - dy) ** 2;
      else distance = (px * dy - py * dx) ** 2 / length;

      if (distance > max) {
        max = distance;
        split = i;
      }
    }

    if (split >= 0) {
      stack.push(split);
    } else {
      result.push(line[end]);
      start = end;
      stack.pop();
    }
  }

  if (line[0] === line[last] && result.length < 4 && tolerance) return simplify(line, stride, 0, work);

  return result;
}

function strokes(mask: Uint8Array, stride: number, tolerance: number): TraceResult {
  const steps = offsets(stride);
  const edges = new Uint8Array(mask.length);
  const work = { remaining: MAX_INSPECTIONS };
  const paths: string[] = [];
  let segments = 0;
  let nodes = 0;

  for (let p = stride; p < mask.length - stride; p += 1) {
    if (!mask[p]) continue;

    edges[p] = connections[neighbors(mask, p, stride)];

    if (edges[p] && ++nodes > MAX_FRONTIER) tooDense();
  }

  const point = (p: number) => `${(p % stride) - 0.5} ${Math.floor(p / stride) - 0.5}`;
  const walk = (start: number) => {
    const line = [start];
    let p = start;

    do {
      const direction = 31 - Math.clz32(edges[p]);

      edges[p] &= ~(1 << direction);
      p += steps[direction];
      edges[p] &= ~(1 << (direction + 4) % 8);
      line.push(p);
    } while (p !== start && mask[p] === 2);

    const points = simplify(line, stride, tolerance, work, mask[start] > 2 && mask[p] > 2);

    segments += points.length - 1;

    if (paths.length >= MAX_STROKES || segments > MAX_SEGMENTS) tooDense();

    const closed = p === start;

    if (closed) points.pop();

    paths.push(`M${points.map(point).join('L')}${closed ? 'Z' : ''}`);
  };

  // Retain original degree while consuming edges. Stop at every shared
  // junction. Any remaining edges then belong to independent cycles.
  for (let p = 0; p < mask.length; p += 1) mask[p] = degree[edges[p]];
  for (let p = 0; p < mask.length; p += 1) {
    if (mask[p] !== 2) while (edges[p]) walk(p);
  }
  for (let p = 0; p < mask.length; p += 1) {
    if (edges[p]) walk(p);
  }

  return { contours: paths.length, d: paths.join(''), segments };
}

export function traceCenterline(source: CenterlineSource, options: TraceOptions): TraceResult {
  const mask = thresholdMask(source, options);
  const stride = source.width + 2;

  despeckle(mask, stride, options.speckle);
  thin(mask, stride);

  return strokes(mask, stride, options.optimize);
}
