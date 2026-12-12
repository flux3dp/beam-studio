// Pixels marked 1 are material. Everything outside the sample is a solid rim.
export interface Raster {
  height: number;
  pixels: Uint8Array;
  width: number;
}

// Separate the smallest flecks from the actual silhouettes before cutting.
// Four-way neighbours are intentional. A single diagonal contact will fall apart.
export function connect(mask: Raster, tab: number, minimum: number): number {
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
  if (minimum > 1) return connect(mask, tab, 1);

  if (tab === 0) {
    for (const region of loose) {
      for (const i of region) pixels[i] = 0;
    }

    return loose.length;
  }

  if (loose.length > 80) return loose.length;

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
export function trace(mask: Raster, unit: number, offset: number): null | string[] {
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
  const coord = (q: number) => Number((offset + (unit * q) / 2).toFixed(3));
  const point = (p: number, q = p) =>
    `${coord(((p % pitch) + (q % pitch)) / 2)} ${coord((Math.floor(p / pitch) + Math.floor(q / pitch)) / 2)}`;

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
    const corners = cycle.filter((p, i) => 2 * p !== cycle[(i + 1) % n] + cycle[(i + n - 1) % n]);

    // Round only within half an edge and never further than one pixel from a vertex.
    // Split long straight runs before rounding to retain narrow necks and crisp corners.
    const points: number[] = [];

    for (const [i, p] of corners.entries()) {
      const q = corners[(i + 1) % corners.length];
      const len = Math.max(
        Math.abs((p % pitch) - (q % pitch)),
        Math.abs(Math.floor(p / pitch) - Math.floor(q / pitch)),
      );

      points.push(p);

      if (len > 4) points.push(p + (2 * (q - p)) / len, q - (2 * (q - p)) / len);
    }

    const commands = points.map((p, i) => `Q${point(p)} ${point(p, points[(i + 1) % points.length])}`);

    loops.push(`M${point(points[points.length - 1], points[0])}${commands.join('')}Z`);

    if (loops.length > 240) return null;
  }

  return loops;
}
