export interface Point {
  x: number;
  y: number;
}

export interface Box extends Point {
  height: number;
  width: number;
}

export type Mode = 'deform' | 'shear' | 'warp';

export interface Field {
  // Bounds on the Euclidean norm of each first and second partial over the unit square.
  first: number;
  map: (u: number, v: number) => Point;
  second: number;
  straight: boolean;
}

export const subtract = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
export const cross = (a: Point, b: Point): number => a.x * b.y - a.y * b.x;

const norm = (a: Point) => Math.hypot(a.x, a.y);

export function grid(box: Box, side: 2 | 4): Point[] {
  if (![box.x, box.y, box.width, box.height].every(Number.isFinite) || box.width <= 0 || box.height <= 0) {
    throw new RangeError('Empty selection');
  }

  return Array.from({ length: side * side }, (_, i) => ({
    x: box.x + ((i % side) * box.width) / (side - 1),
    y: box.y + (Math.floor(i / side) * box.height) / (side - 1),
  }));
}

// Apply horizontal shear, then vertical shear. Determinant stays one for every angle pair.
export function shearMatrix(box: Box, horizontal: number, vertical: number) {
  if (![horizontal, vertical].every((angle) => Number.isFinite(angle) && Math.abs(angle) <= 80)) {
    throw new RangeError('Shear angle');
  }

  const c = Math.tan((horizontal * Math.PI) / 180);
  const b = Math.tan((vertical * Math.PI) / 180);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;

  return { a: 1, b, c, d: 1 + b * c, e: -c * cy, f: -b * (cx + c * cy) };
}

export function shearGrid(box: Box, horizontal: number, vertical: number): Point[] {
  const m = shearMatrix(box, horizontal, vertical);

  return grid(box, 2).map(({ x, y }) => ({ x: x + m.c * y + m.e, y: m.b * x + m.d * y + m.f }));
}

function projective([a, b, c, d]: Point[]): Field {
  const right = subtract(b, d);
  const bottom = subtract(c, d);
  const diag = subtract(subtract(a, b), subtract(c, d));
  const det = cross(right, bottom);
  const g = cross(diag, bottom) / det;
  const h = cross(right, diag) / det;
  const minW = Math.min(1, 1 + g, 1 + h, 1 + g + h);
  const u = subtract(b, a);
  const v = subtract(c, a);

  if (cross(u, v) <= 1e-9 || !Number.isFinite(minW) || minW < 1e-6) throw new RangeError('Folded corners');

  // Work relative to the first corner to keep derivative bounds translation invariant.
  const ax = u.x * (1 + g);
  const ay = u.y * (1 + g);
  const bx = v.x * (1 + h);
  const by = v.y * (1 + h);
  const radius = Math.max(norm(u), norm(v), norm(subtract(d, a)));
  const slope = Math.max(Math.abs(g), Math.abs(h));
  const first = (Math.max(Math.hypot(ax, ay), Math.hypot(bx, by)) + radius * slope) / minW;

  return {
    first,
    map: (x, y) => {
      const w = 1 + g * x + h * y;

      return { x: a.x + (ax * x + bx * y) / w, y: a.y + (ay * x + by * y) / w };
    },
    second: (2 * slope * first) / minW,
    straight: true,
  };
}

const basis = (t: number) => [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];

// Evaluate the two analytic first partials on a grid that includes all four boundaries.
// The derivative nets use the quadratic Bernstein basis on the differentiated axis.
const divisions = 32;
const samples = Array.from({ length: divisions + 1 }, (_, i) => {
  const t = i / divisions;

  return { cubic: basis(t), quadratic: [(1 - t) ** 2, 2 * t * (1 - t), t ** 2] };
});

function segmentsMeet(a: Point, b: Point, c: Point, d: Point): boolean {
  if (
    Math.max(a.x, b.x) < Math.min(c.x, d.x) ||
    Math.max(c.x, d.x) < Math.min(a.x, b.x) ||
    Math.max(a.y, b.y) < Math.min(c.y, d.y) ||
    Math.max(c.y, d.y) < Math.min(a.y, b.y)
  ) {
    return false;
  }

  const ab = subtract(b, a);
  const cd = subtract(d, c);

  return (
    cross(ab, subtract(c, a)) * cross(ab, subtract(d, a)) <= 0 &&
    cross(cd, subtract(a, c)) * cross(cd, subtract(b, c)) <= 0
  );
}

function validatePatch(du: Point[], dv: Point[], map: Field['map']) {
  for (const v of samples) {
    for (const u of samples) {
      let ux = 0;
      let uy = 0;
      let vx = 0;
      let vy = 0;

      for (let i = 0; i < 12; i++) {
        const wu = u.quadratic[i % 3] * v.cubic[Math.floor(i / 3)];
        const wv = u.cubic[i % 4] * v.quadratic[Math.floor(i / 4)];

        ux += wu * du[i].x;
        uy += wu * du[i].y;
        vx += wv * dv[i].x;
        vy += wv * dv[i].y;
      }

      // Both partials omit the same positive factor of three.
      if (!(ux * vy - uy * vx > 1e-10 * Math.hypot(ux, uy) * Math.hypot(vx, vy))) {
        throw new RangeError('Folded control grid');
      }
    }
  }

  // Walk clockwise, including each corner exactly once.
  const t = Array.from({ length: divisions }, (_, i) => i / divisions);
  const boundary = [
    ...t.map((u) => map(u, 0)),
    ...t.map((v) => map(1, v)),
    ...t.map((u) => map(1 - u, 1)),
    ...t.map((v) => map(0, 1 - v)),
  ];

  for (let i = 0; i < boundary.length; i++) {
    for (let j = i + 2; j < boundary.length; j++) {
      const end = (j + 1) % boundary.length;

      if (end !== i && segmentsMeet(boundary[i], boundary[i + 1], boundary[j], boundary[end])) {
        throw new RangeError('Crossed patch boundary');
      }
    }
  }
}

function bicubic(points: Point[]): Field {
  const du: Point[] = [];
  const dv: Point[] = [];
  let second = 0;

  for (let i = 0; i < 16; i++) {
    const column = i % 4;
    const row = Math.floor(i / 4);
    const edge = (offset: number, step: number) => subtract(points[i + offset + step], points[i + offset]);

    if (column < 3) du.push(edge(0, 1));

    if (row < 3) dv.push(edge(0, 4));

    if (column < 2) second = Math.max(second, 6 * norm(subtract(edge(1, 1), edge(0, 1))));

    if (row < 2) second = Math.max(second, 6 * norm(subtract(edge(4, 4), edge(0, 4))));

    if (column < 3 && row < 3) second = Math.max(second, 9 * norm(subtract(edge(4, 1), edge(0, 1))));
  }

  const map = (u: number, v: number) => {
    const bu = basis(u);
    const bv = basis(v);
    let x = 0;
    let y = 0;

    for (let i = 0; i < 16; i++) {
      const weight = bu[i % 4] * bv[Math.floor(i / 4)];

      x += weight * points[i].x;
      y += weight * points[i].y;
    }

    return { x, y };
  };

  validatePatch(du, dv, map);

  return {
    first: 3 * Math.max(...du.map(norm), ...dv.map(norm)),
    map,
    second,
    straight: false,
  };
}

export function createField(points: Point[]): Field {
  if (!points.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y))) throw new RangeError('Invalid point');

  if (points.length === 4) return projective(points);

  if (points.length === 16) return bicubic(points);

  throw new RangeError('Invalid grid size');
}

export const normalize = (p: Point, box: Box): Point => ({
  x: (p.x - box.x) / box.width,
  y: (p.y - box.y) / box.height,
});
