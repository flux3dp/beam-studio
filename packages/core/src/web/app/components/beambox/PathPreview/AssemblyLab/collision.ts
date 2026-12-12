import type { Vec3 } from './types';

export interface CollisionInput {
  /** Sheets belonging to the same physical instance share an ID. Matrices include thickness. */
  instances: Array<{ id: string; matrix: number[]; partId: string }>;
  /** A compound part has one entry per sheet. Positions are non-indexed, with unit height. */
  parts: Array<{ id: string; positions: Float32Array }>;
}

export type CollisionPair = [string, string];
export interface CollisionRequest {
  instances: CollisionInput['instances'];
  /** Omitted only when this session has already sent the exact same meshes. */
  parts?: CollisionInput['parts'];
  ticket?: number;
}

export type CollisionResponse = ({ error: string } | { pairs: CollisionPair[] }) & { ticket?: number };

const contact = 1e-5; // mm, below the source contour grid of 0.001 mm
const maxPrisms = 200_000;
const maxTests = 1_000_000;
const maxPairs = 10_000;

interface Source {
  // Indices into the existing position buffer. There are no triangles over holes.
  caps: number[];
  maxX: number;
  maxY: number;
  minX: number;
  minY: number;
  positions: Float32Array;
}

function readSource(positions: Float32Array): Source {
  const caps: number[] = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < positions.length; i += 9) {
    for (let j = i; j < i + 9; j += 3) {
      if (!Number.isFinite(positions[j] + positions[j + 1]) || (positions[j + 2] !== 0 && positions[j + 2] !== 1)) {
        throw new Error('Invalid sheet vertex');
      }
    }

    if (positions[i + 2] !== 1 || positions[i + 5] !== 1 || positions[i + 8] !== 1) continue;

    const ax = positions[i];
    const ay = positions[i + 1];
    const bx = positions[i + 3];
    const by = positions[i + 4];
    const cx = positions[i + 6];
    const cy = positions[i + 7];

    if ((bx - ax) * (cy - ay) === (cx - ax) * (by - ay)) continue;

    minX = Math.min(minX, ax, bx, cx);
    minY = Math.min(minY, ay, by, cy);
    maxX = Math.max(maxX, ax, bx, cx);
    maxY = Math.max(maxY, ay, by, cy);
    caps.push(i);
  }

  if (!caps.length || !Number.isFinite(minX + minY + maxX + maxY)) throw new Error('Invalid sheet caps');

  return { caps, maxX, maxY, minX, minY, positions };
}

type Bounds = [number, number, number, number, number, number];

interface Prism {
  bounds: Bounds;
  // Two base edges, extrusion, and (triangular caps only) the third base edge.
  edges: Vec3[];
  origin: Vec3;
}

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function prism(matrix: number[], a: Vec3, b: Vec3, c: Vec3, box = false): Prism {
  const w: Vec3 = [matrix[8], matrix[9], matrix[10]];
  const edges = [minus(b, a), minus(c, a), w];
  const bounds: Bounds = [0, 0, 0, 0, 0, 0];

  if (!box) edges.push(minus(c, b));

  for (let k = 0; k < 3; k++) {
    const d = box ? b[k] + c[k] - a[k] : a[k];

    bounds[k] = Math.min(a[k], b[k], c[k], d) + Math.min(0, w[k]);
    bounds[k + 3] = Math.max(a[k], b[k], c[k], d) + Math.max(0, w[k]);
  }

  return { bounds, edges, origin: a };
}

function overlaps(a: Bounds, b: Bounds): boolean {
  for (let k = 0; k < 3; k++) {
    if (a[k + 3] <= b[k] + contact || b[k + 3] <= a[k] + contact) return false;
  }

  return true;
}

// Project the base vertices and then extend the interval along the extrusion. Subtract the
// origins first so large world translations cancel. The tolerance is in mm on every axis.
function separated(a: Prism, b: Prism, u: Vec3, v: Vec3): boolean {
  const axis: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const length2 = dot(axis, axis);

  if (length2 <= 1e-24 * dot(u, u) * dot(v, v)) return false;

  const epsilon = contact * Math.sqrt(length2);
  const offset =
    axis[0] * (b.origin[0] - a.origin[0]) +
    axis[1] * (b.origin[1] - a.origin[1]) +
    axis[2] * (b.origin[2] - a.origin[2]);
  const ax = dot(axis, a.edges[0]);
  const ay = dot(axis, a.edges[1]);
  const az = dot(axis, a.edges[2]);
  const bx = dot(axis, b.edges[0]);
  const by = dot(axis, b.edges[1]);
  const bz = dot(axis, b.edges[2]);
  const ad = a.edges.length === 3 ? ax + ay : 0;
  const bd = b.edges.length === 3 ? bx + by : 0;

  return (
    Math.max(0, ax, ay, ad) + Math.max(0, az) <= offset + Math.min(0, bx, by, bd) + Math.min(0, bz) + epsilon ||
    offset + Math.max(0, bx, by, bd) + Math.max(0, bz) <= Math.min(0, ax, ay, ad) + Math.min(0, az) + epsilon
  );
}

function intersects(a: Prism, b: Prism): boolean {
  // A separating axis is either normal to a face, or perpendicular to one edge from each
  // prism. Testing the latter is essential for skew, arbitrarily rotated parts.
  for (const edges of [a.edges, b.edges]) {
    if (separated(a, b, edges[0], edges[1])) return false;

    for (const edge of edges) {
      if (edge !== edges[2] && separated(a, b, edge, edges[2])) return false;
    }
  }

  for (const u of a.edges) {
    for (const v of b.edges) {
      if (separated(a, b, u, v)) return false;
    }
  }

  return true;
}

interface Sheet {
  box: Prism;
  id: string;
  matrix: number[];
  source: Source;
  tree?: Tree;
}

// THREE.Matrix4.elements is column-major. Project z=0 once, then use column 3 as the
// world-space thickness vector. The same calculation works for an upside-down sheet.
const base = (m: number[], x: number, y: number): Vec3 => [
  m[0] * x + m[4] * y + m[12],
  m[1] * x + m[5] * y + m[13],
  m[2] * x + m[6] * y + m[14],
];

function makeSheet(id: string, matrix: number[], source: Source): Sheet {
  const { maxX, maxY, minX, minY } = source;
  const m = matrix;
  const determinant =
    m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);

  if (
    !m.every(Number.isFinite) ||
    !Number.isFinite(determinant) ||
    determinant === 0 ||
    m[3] ||
    m[7] ||
    m[11] ||
    m[15] !== 1
  ) {
    throw new Error('Expected a nondegenerate affine transform');
  }

  const box = prism(m, base(m, minX, minY), base(m, maxX, minY), base(m, minX, maxY), true);

  if (!box.bounds.every(Number.isFinite)) throw new Error('Invalid sheet bounds');

  return { box, id, matrix, source };
}

type Tree = { bounds: Bounds } & ({ left: Tree; right: Tree } | { prisms: Prism[] });

function buildTree(prisms: Prism[]): Tree {
  const bounds: Bounds = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];

  for (const item of prisms) {
    for (let k = 0; k < 3; k++) {
      bounds[k] = Math.min(bounds[k], item.bounds[k]);
      bounds[k + 3] = Math.max(bounds[k + 3], item.bounds[k + 3]);
    }
  }

  if (prisms.length <= 6) return { bounds, prisms };

  let axis = 0;

  for (let k = 1; k < 3; k++) {
    if (bounds[k + 3] - bounds[k] > bounds[axis + 3] - bounds[axis]) axis = k;
  }

  const center = ({ bounds }: Prism) => bounds[axis] + bounds[axis + 3];

  prisms.sort((a, b) => center(a) - center(b));

  const middle = Math.floor(prisms.length / 2);

  return { bounds, left: buildTree(prisms.slice(0, middle)), right: buildTree(prisms.slice(middle)) };
}

interface Budget {
  prisms: number;
  tests: number;
}

function treeFor(sheet: Sheet, budget: Budget): Tree {
  if (sheet.tree) return sheet.tree;

  const { matrix, source } = sheet;
  const { caps, positions } = source;

  budget.prisms -= caps.length;

  if (budget.prisms < 0) throw new RangeError('Too many candidate prisms');

  const point = (i: number) => base(matrix, positions[i], positions[i + 1]);

  sheet.tree = buildTree(caps.map((i) => prism(matrix, point(i), point(i + 3), point(i + 6))));

  return sheet.tree;
}

function clash(a: Tree, b: Tree, budget: Budget): boolean {
  if (!overlaps(a.bounds, b.bounds)) return false;

  if ('left' in a) return clash(a.left, b, budget) || clash(a.right, b, budget);

  if ('left' in b) return clash(a, b.left, budget) || clash(a, b.right, budget);

  for (const p of a.prisms) {
    for (const q of b.prisms) {
      if (!overlaps(p.bounds, q.bounds)) continue;

      if (--budget.tests < 0) throw new RangeError('Too many collision tests');

      if (intersects(p, q)) return true;
    }
  }

  return false;
}

// Only local cap indices and bounds survive across poses. World bounds, BVHs and
// result pairs belong to the individual request.
export function prepareCollision(parts: CollisionInput['parts']) {
  const sources = new Map<string, Source>();

  for (const { id, positions } of parts) {
    if (!id || sources.has(id)) throw new Error('Missing or duplicate sheet ID');

    sources.set(id, readSource(positions));
  }

  return (instances: CollisionInput['instances']) => detect(instances, sources);
}

function detect(instances: CollisionInput['instances'], sources: Map<string, Source>): CollisionPair[] {
  const sheets = instances.map(({ id, matrix, partId }) => {
    const source = sources.get(partId);

    if (!id || !source) throw new Error('Missing assembly instance or sheet');

    return makeSheet(id, matrix, source);
  });

  // Sweep over world bounds before allocating any per-instance triangle trees.
  sheets.sort((a, b) => a.box.bounds[0] - b.box.bounds[0]);

  const budget: Budget = { prisms: maxPrisms, tests: maxTests };
  const conflicts = new Map<string, Set<string>>();
  const pairs: CollisionPair[] = [];

  for (const [i, a] of sheets.entries()) {
    for (let j = i + 1; j < sheets.length; j++) {
      const b = sheets[j];

      if (b.box.bounds[0] + contact >= a.box.bounds[3]) break;

      if (a.id === b.id || !overlaps(a.box.bounds, b.box.bounds)) continue;

      const [first, second] = a.id < b.id ? [a.id, b.id] : [b.id, a.id];

      if (conflicts.get(first)?.has(second)) continue;

      if (--budget.tests < 0) throw new RangeError('Too many collision tests');

      if (!intersects(a.box, b.box) || !clash(treeFor(a, budget), treeFor(b, budget), budget)) continue;

      if (pairs.length >= maxPairs) throw new RangeError('Too many conflicting pairs');

      const hits = conflicts.get(first) ?? new Set<string>();

      hits.add(second);
      conflicts.set(first, hits);
      pairs.push([first, second]);
    }
  }

  const compare = (a: string, b: string) => (a === b ? 0 : a < b ? -1 : 1);

  return pairs.sort(([a, b], [c, d]) => compare(a, c) || compare(b, d));
}

export const detectCollisions = ({ instances, parts }: CollisionInput): CollisionPair[] =>
  prepareCollision(parts)(instances);
