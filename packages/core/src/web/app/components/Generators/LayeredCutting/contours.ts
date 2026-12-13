// Pixels marked 1 are material. Everything outside the sample is a solid rim.
export interface Raster {
  /** Imported artwork has unknown grey levels. Authored samples use a fixed palette. */
  adaptive?: boolean;
  /** Fill the base of raised motifs in generated landscapes before adding bridges. */
  ground?: boolean;
  height: number;
  pixels: Uint8Array;
  /** Optional independent silhouettes from the far horizon to the foreground. */
  planes?: Uint8Array[];
  /** Generated poster with a light sky and a darker focal subject. */
  poster?: boolean;
  width: number;
}

// Separate the smallest flecks from the actual silhouettes before cutting.
// Four-way neighbours are intentional. A single diagonal contact will fall apart.
export function connect(mask: Raster, tab: number, minimum: number, ground = false, previous?: Uint8Array): number {
  const { height: h, pixels, width: w } = mask;
  const visited = new Uint8Array(pixels.length);
  const supported = new Uint8Array(pixels.length);
  const queue = new Int32Array(pixels.length);
  const loose: Int32Array[] = [];
  const edge = (i: number) => i % w === 0 || i % w === w - 1 || i < w || i + w >= pixels.length;

  for (let start = 0; start < pixels.length; start++) {
    if (visited[start]) continue;

    const material = pixels[start];
    let size = 0;
    let rim = false;
    const visit = (i: number) => {
      if (!visited[i] && pixels[i] === material) {
        visited[i] = 1;
        queue[size++] = i;
      }
    };

    visit(start);
    for (let j = 0; j < size; j++) {
      const i = queue[j];

      if (edge(i)) rim = true;

      if (i % w) visit(i - 1);

      if (i % w !== w - 1) visit(i + 1);

      if (i >= w) visit(i - w);

      if (i + w < pixels.length) visit(i + w);
    }

    if (minimum > 1) {
      if (size < minimum && (!rim || !material)) {
        for (let j = 0; j < size; j++) pixels[queue[j]] = 1 - material;
      }
    } else if (material && rim) {
      for (let j = 0; j < size; j++) supported[queue[j]] = 1;
    } else if (material) {
      loose.push(queue.slice(0, size));
    }
  }

  // Filling a tiny aperture can join two islands. Relabel on the cleaned mask.
  if (minimum > 1) return connect(mask, tab, 1, ground, previous);

  if (tab === 0) {
    for (const region of loose) {
      for (const i of region) pixels[i] = 0;
    }

    return loose.length;
  }

  if (loose.length > 80) return loose.length;

  if (ground) {
    let changed = false;

    // A roof can be darker than its hillside. If the skyline is already cut
    // into the supported sheet behind it, let that sheet show through. Test
    // both area and upper edge so dark objects against a solid field survive.
    for (const region of loose) {
      if (region.length < pixels.length * 0.002) continue;

      const base = new Int32Array(w).fill(-1);
      const top = new Int32Array(w).fill(pixels.length);

      for (const p of region) {
        base[p % w] = Math.max(p, base[p % w]);
        top[p % w] = Math.min(p, top[p % w]);
      }

      const feet = base.filter((p) => p >= 0);

      if (feet.length < Math.max(2 * tab, w * 0.04)) continue;

      if (previous) {
        const edge = top.filter((p) => p < pixels.length && p >= 2 * w && (!previous[p - w] || !previous[p - 2 * w]));

        if (edge.length >= feet.length * 0.45 && region.filter((p) => previous[p]).length >= region.length * 0.96) {
          for (const p of region) pixels[p] = 0;
          changed = true;
          continue;
        }
      }

      // Close only short gaps below the lowest points. Preserve windows
      // and never build a long wall through a valley to reach the rim.
      const landing = feet.map((p) => {
        let next = p + w;

        while (next < pixels.length && !supported[next]) next += w;

        return next;
      });

      if (
        landing.some(
          (p, i) => p >= pixels.length || p - feet[i] > pixels.length * 0.12 || feet[i] < pixels.length * 0.38,
        )
      ) {
        continue;
      }

      for (const [i, start] of feet.entries()) {
        for (let p = start + w; p < landing[i]; p += w) pixels[p] = 1;
      }
      changed = true;
    }

    // Newly joined bases can also support other islands.
    if (changed) return connect(mask, tab, 1);
  }

  // Start with the largest islands. A short connection to an already supported
  // silhouette is usually much less conspicuous than a strut across the sky.
  let count = 0;

  for (const region of loose.sort((a, b) => b.length - a.length)) {
    let length = Math.max(w, h);
    let anchor = region[0];
    let step = w;

    for (const p of region) {
      if (supported[p]) {
        length = 0;
        break;
      }

      const x = p % w;
      const y = Math.floor(p / w);

      for (const direction of [w, 1, -1, -w]) {
        const limit = direction === w ? h - 1 - y : direction === -w ? y : direction === 1 ? w - 1 - x : x;

        if (pixels[p + direction] && !supported[p + direction]) continue;

        let gap = 0;

        while (gap < limit && gap < length && !supported[p + (gap + 1) * direction]) gap++;

        if (gap >= length) continue;

        length = gap;
        step = direction;
        anchor = p;
      }
    }

    if (length > 0) {
      const horizontal = Math.abs(step) === 1;
      const stride = horizontal ? w : 1;
      const cross = horizontal ? Math.floor(anchor / w) : anchor % w;
      const start = Math.max(-cross, Math.min(-Math.floor(tab / 2), (horizontal ? h : w) - cross - tab));

      count++;
      for (let k = 0; k <= length; k++) {
        for (let j = start; j < start + tab; j++) {
          const idx = anchor + k * step + stride * j;

          supported[idx] = 1;
          pixels[idx] = 1;
        }
      }
    }

    for (const i of region) supported[i] = 1;
  }

  return count;
}

// A separable box filter before thresholding suppresses isolated JPEG noise.
// Clamp at the edges to avoid introducing an artificial outline at the rim.
export function soften({ height, pixels, width }: Raster, radius: number): Uint8Array {
  if (!radius) return pixels;

  const pass = (input: Uint8Array, size: number, stride: number) => {
    const output = new Uint8Array(input.length);

    for (let i = 0; i < input.length; i++) {
      const at = Math.floor(i / stride) % size;
      let value = 0;

      for (let j = -radius; j <= radius; j++) {
        const delta = Math.max(-at, Math.min(size - 1 - at, j));

        value += input[i + delta * stride];
      }
      output[i] = Math.round(value / (radius * 2 + 1));
    }

    return output;
  };

  return pass(pass(pixels, width, 1), height, width);
}

// March between pixel centres on a half-pixel grid. At a saddle, separate the
// two diagonally touching material cells so a corner alone is never a joint.
export function trace(mask: Raster, unit: number, offset: number, field?: Uint8Array): null | string[] {
  const { height: h, pixels, width: w } = mask;
  const pitch = 2 * w + 1;
  const graph = new Map<number, number[]>();
  const hole = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && pixels[y * w + x] === 0;
  const link = (a: number, b: number) => {
    if (!graph.has(a)) graph.set(a, []);

    if (!graph.has(b)) graph.set(b, []);

    graph.get(a)!.push(b);
    graph.get(b)!.push(a);
  };

  for (let y = 0; y <= h; y++) {
    for (let x = 0; x <= w; x++) {
      const tl = hole(x - 1, y - 1);
      const tr = hole(x, y - 1);
      const bl = hole(x - 1, y);
      const br = hole(x, y);
      const center = y * 2 * pitch + x * 2;
      const edges: number[] = [];

      if (tl !== tr) edges.push(center - pitch);

      if (tr !== br) edges.push(center + 1);

      if (bl !== br) edges.push(center + pitch);

      if (tl !== bl) edges.push(center - 1);

      if (edges.length === 4) {
        if (!tl) edges.push(edges.shift()!);

        link(edges[2], edges[3]);
      }

      if (edges.length) link(edges[0], edges[1]);
    }

    if (graph.size > 10000) return null;
  }

  const loops: string[] = [];
  const coord = (value: number) => Number((offset + unit * value).toFixed(3));
  const vertex = (p: number) => {
    const x = (p % pitch) / 2;
    const y = Math.floor(p / pitch) / 2;

    if (!field || !x || x === w || !y || y === h) return { x, y };

    // Interpolate along the crossed edge only. Keep the rim and repaired
    // pixels exact, and reserve at least half a pixel across a narrow neck.
    const horizontal = Number.isInteger(x);
    const b = Math.floor(y) * w + Math.floor(x);
    const a = b - (horizontal ? 1 : w);

    if (field[a] < 128 !== !!pixels[a] || field[b] < 128 !== !!pixels[b]) return { x, y };

    const delta = Math.max(-0.25, Math.min(0.25, (127.5 - field[a]) / (field[b] - field[a]) - 0.5));

    return horizontal ? { x: x + delta, y } : { x, y: y + delta };
  };
  const point = (p: ReturnType<typeof vertex>, q = p) => `${coord((p.x + q.x) / 2)} ${coord((p.y + q.y) / 2)}`;

  for (const start of graph.keys()) {
    const cycle: number[] = [];
    let previous = -1;
    let current = start;

    do {
      const pair = graph.get(current);

      if (pair?.length !== 2) return null;

      graph.delete(current);
      cycle.push(current);

      const next = pair[0] === previous ? pair[1] : pair[0];

      previous = current;
      current = next;
    } while (current !== start);

    const n = cycle.length;
    // Interpolate before simplifying. A run that looks straight on the pixel
    // grid can still be a curved boundary in the continuous coverage field.
    // Keep both neighbours of each turn to limit rounding to one grid step.
    const samples = cycle.map(vertex);
    const turns = samples.map((p, i) => {
      const before = samples[(i + n - 1) % n];
      const after = samples[(i + 1) % n];

      return Math.abs(2 * p.x - before.x - after.x) + Math.abs(2 * p.y - before.y - after.y) > 1e-6;
    });
    const vertices = samples.filter((_, i) => turns[i] || turns[(i + n - 1) % n] || turns[(i + 1) % n]);
    const commands = vertices.map((p, i) => {
      const before = vertices[(i + vertices.length - 1) % vertices.length];
      const after = vertices[(i + 1) % vertices.length];
      const end = point(p, after);
      // A redundant collinear Bézier can be classified as a tiny loop when
      // converted to cubic coordinates by the SVG importer.
      const straight = (p.x - before.x) * (after.y - p.y) === (p.y - before.y) * (after.x - p.x);

      return straight ? `L${end}` : `Q${point(p)} ${end}`;
    });

    loops.push(`M${point(vertices[vertices.length - 1], vertices[0])}${commands.join('')}Z`);

    if (loops.length > 240) return null;
  }

  return loops;
}
