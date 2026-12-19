import paper from 'paper';

import { readPaths } from '@core/app/svgedit/dashes/geometry';

import type { Piece } from '../types';

import { closedFaces } from './openCuts';

export interface Ring {
  id: number;
  path: paper.Path;
  piece: Piece;
  subpath: number;
}

export interface Finding {
  distance: number;
  from: paper.Point;
  key: string;
  kind: 'duplicate' | 'island' | 'margin' | 'web';
  other: Ring;
  source: Ring;
  to: paper.Point;
}

export interface Inspection {
  contacts: number;
  duplicates: Map<Ring, Ring[]>;
  findings: Map<number, Finding[]>;
  parents: Map<number, number>;
  reconstructed: boolean;
  rings: Ring[];
  roots: Ring[];
}

type Problem = 'crossing' | 'degenerate' | 'gap' | 'open' | 'self';

export class ContourError extends Error {
  constructor(
    readonly reason: Problem,
    readonly ring: Ring,
    readonly point = ring.path.bounds.center,
    readonly other?: Ring,
    readonly contacts = 0,
  ) {
    super(reason);
    this.name = 'ContourError';
  }
}

const tolerance = 0.005;

// Polygons do not cross. The shortest connector therefore starts or ends at
// a vertex. Scan both directions (including projections onto long edges).
function closest(a: paper.Point[], b: paper.Point[]) {
  let from = a[0];
  let to = b[0];
  let squared = Infinity;

  function project(points: paper.Point[], polygon: paper.Point[], reverse: boolean) {
    let p = polygon[polygon.length - 1];

    for (const q of polygon) {
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const length2 = dx * dx + dy * dy;

      if (!length2) continue;

      for (const point of points) {
        const t = Math.max(0, Math.min(1, ((point.x - p.x) * dx + (point.y - p.y) * dy) / length2));
        const x = p.x + t * dx;
        const y = p.y + t * dy;
        const dist = (x - point.x) ** 2 + (y - point.y) ** 2;

        if (dist >= squared) continue;

        squared = dist;
        from = reverse ? new paper.Point(x, y) : point;
        to = reverse ? point : new paper.Point(x, y);
      }
      p = q;
    }
  }

  project(a, b, false);
  project(b, a, true);

  return { distance: Math.sqrt(squared), from, to };
}

export function children(scene: Inspection, ring: Ring) {
  return scene.rings.filter(({ id }) => scene.parents.get(id) === ring.id);
}

// Paper can report a loop within a short, straight cubic due to rounding.
// If either coordinate progresses monotonically, two different times on
// that cubic cannot reach the same point. Keep all hits between segments.
export function isSelfIntersection(hit: paper.CurveLocation) {
  if (hit.index !== hit.intersection.index) return true;

  const [x0, y0, x1, y1, x2, y2, x3, y3] = hit.curve.values;
  const monotone = (a: number, b: number, c: number, d: number) =>
    a !== d && ((a <= b && b <= c && c <= d) || (a >= b && b >= c && c >= d));

  return !monotone(x0, x1, x2, x3) && !monotone(y0, y1, y2, y3);
}

// Adjacent parts may share a point or a complete cut. Touching an inside
// contour (e.g. a hole through the rim) is not an external shared boundary.
function adjacent(a: paper.Path, b: paper.Path, hits: paper.CurveLocation[]) {
  if (!a.bounds.intersects(b.bounds)) return true;

  if (hits.some((hit) => hit.isCrossing())) return false;

  const overlap = a.intersect(b, { insert: false }) as paper.CompoundPath | paper.Path;

  return !overlap.pathData && overlap.area === 0;
}

function analyze(rings: Ring[], duplicates = new Map<Ring, Ring[]>(), faces = new Set<Ring>()): Inspection {
  const parents = new Map<number, number>();
  const scene: Inspection = {
    contacts: 0,
    duplicates,
    findings: new Map(),
    parents,
    reconstructed: faces.size > 0,
    rings,
    roots: [],
  };
  let budget = 4096;
  const vertices = new Map<number, paper.Point[]>();

  // Diagnose the source contours before spending the distance-sampling budget.
  for (const ring of rings) {
    const { path } = ring;

    if (!path.closed) throw new ContourError('open', ring, path.firstSegment?.point);

    const hit = path.getIntersections(path).find(isSelfIntersection);

    if (hit) throw new ContourError('self', ring, hit.point);

    if (!Number.isFinite(path.area) || Math.abs(path.area) < 0.001) throw new ContourError('degenerate', ring);
  }

  // Independent outlines (e.g. the Monstera leaves) need exact intersection
  // tests but no sampled distance calculation. Spend the budget only on pairs.
  function polygon(ring: Ring) {
    const cached = vertices.get(ring.id);

    if (cached) return cached;

    const copy = ring.path.clone({ insert: false });

    copy.flatten(tolerance);
    budget -= copy.segments.length;

    if (budget < 0) throw new RangeError('Contour budget exceeded');

    if (copy.segments.length < 3) throw new ContourError('degenerate', ring);

    const points = copy.segments.map(({ point }) => point);

    vertices.set(ring.id, points);

    return points;
  }

  // Keep contact and overlap distinct. Bound the work for complex layouts.
  let contactBudget = 256;

  const smallest = new Map<number, number>();

  function considerParent(child: Ring, outer: Ring) {
    const area = Math.abs(outer.path.area);

    if (area <= Math.abs(child.path.area) || area >= (smallest.get(child.id) ?? Infinity)) return;

    if (!outer.path.bounds.contains(child.path.bounds) || !outer.path.contains(child.path.interiorPoint)) return;

    parents.set(child.id, outer.id);
    smallest.set(child.id, area);
  }

  for (const [index, ring] of rings.entries()) {
    const { path } = ring;
    const bounds = path.bounds.expand(0.001);

    for (const candidate of rings.slice(0, index)) {
      const other = candidate.path;

      if (!bounds.intersects(other.bounds)) continue;

      const hits = path.getIntersections(other);

      if (hits.length) {
        if (--contactBudget < 0) throw new RangeError('Contour contact budget exceeded');

        // Two bounded faces traced from the same planar cut network can
        // share curves. Their source intersections were already split.
        if (!(faces.has(ring) && faces.has(candidate)) && !adjacent(path, other, hits)) {
          throw new ContourError('crossing', ring, hits[0].point, candidate, scene.contacts);
        }

        scene.contacts++;
        // A diagonal may pass through the centre of both bounding boxes.
        // Neither of these neighbouring parts can be the other's hole.
        continue;
      }

      considerParent(ring, candidate);
      considerParent(candidate, ring);
    }
  }

  scene.roots = rings
    .filter(({ id }) => !parents.has(id))
    .sort(
      (a, b) => Number(b.piece.selected) - Number(a.piece.selected) || Math.abs(b.path.area) - Math.abs(a.path.area),
    );

  const byParent = new Map<number, Ring[]>();

  for (const ring of rings) {
    const parent = parents.get(ring.id);

    if (parent === undefined) continue;

    const nested = byParent.get(parent) ?? [];

    nested.push(ring);
    byParent.set(parent, nested);
  }

  for (const main of scene.roots) {
    const findings: Finding[] = [];

    function add(kind: Finding['kind'], source: Ring, other: Ring) {
      const gap = closest(polygon(source), polygon(other));

      if (gap.distance < 2 * tolerance) throw new ContourError('gap', source, gap.from, other);

      findings.push({ key: `${kind}-${source.id}-${other.id}`, kind, other, source, ...gap });
    }

    // Every island may contain more holes of its own. Group the warnings
    // under the selected outer part, measuring gaps only against direct neighbours.
    const parts = [main];

    for (const part of parts) {
      const holes = byParent.get(part.id) ?? [];

      for (const [i, hole] of holes.entries()) {
        for (const island of byParent.get(hole.id) ?? []) {
          add('island', island, hole);
          parts.push(island);
        }

        add('margin', hole, part);
        for (let j = 0; j < i; j += 1) add('web', hole, holes[j]);
      }
    }

    scene.findings.set(main.id, findings);
  }

  for (const [duplicate, copies] of duplicates) {
    let main = duplicate.id;

    while (parents.has(main)) main = parents.get(main)!;

    const point = duplicate.path.bounds.center;

    scene.findings.get(main)!.push({
      distance: 0,
      from: point,
      key: `duplicate-${duplicate.id}`,
      kind: 'duplicate',
      other: copies[0],
      source: duplicate,
      to: point,
    });
  }

  return scene;
}

// Ignore redundant straight-line vertices for comparison only. Keep turns,
// backtracking edges and Bézier handles intact, including across the closing edge.
function cutVertices(path: paper.Path) {
  return path.segments.filter((segment) => {
    const { handleIn, handleOut, next, point, previous } = segment;

    if (!handleIn.isZero() || !handleOut.isZero() || !previous.handleOut.isZero() || !next.handleIn.isZero()) {
      return true;
    }

    const dx = point.x - previous.point.x;
    const dy = point.y - previous.point.y;
    const ex = next.point.x - point.x;
    const ey = next.point.y - point.y;

    return dx * ey !== dy * ex || dx * ex + dy * ey <= 0;
  });
}

// Match the complete geometry, including handles, without rounding coordinates.
// A different starting vertex or opposite winding is still the same cut.
function sameCut(a: paper.Segment[], b: paper.Segment[]) {
  if (a.length !== b.length) return false;

  const count = a.length;
  const start = b.findIndex(({ point }) => point.equals(a[0].point));

  if (start < 0) return false;

  return [1, -1].some((direction) =>
    a.every(({ handleIn, handleOut, point }, i) => {
      const next = b[(start + direction * i + count) % count];

      return (
        point.equals(next.point) &&
        handleIn.equals(direction === 1 ? next.handleIn : next.handleOut) &&
        handleOut.equals(direction === 1 ? next.handleOut : next.handleIn)
      );
    }),
  );
}

export function readContours(pieces: Piece[]) {
  const rings: Ring[] = [];
  const duplicates = new Map<Ring, Ring[]>();
  let count = 0;
  const candidates = new Map<number, Array<{ ring: Ring; vertices: paper.Segment[] }>>();
  let bytes = 150_000;
  let nodes = 1600;

  for (const piece of pieces) {
    bytes -= piece.d.length;

    if (bytes < 0) throw new RangeError('Contour budget exceeded');

    const paths = readPaths(piece.d).children as paper.Path[];

    for (const [subpath, path] of paths.entries()) {
      nodes -= path.segments.length;

      if (nodes < 0 || count >= 128) throw new RangeError('Contour budget exceeded');

      // Only normalize the detached analysis paths. Keep genuinely open ends,
      // non-zero edges and curves that return to their starting point.
      if (!path.closed && path.segments.length > 1 && path.firstSegment.point.equals(path.lastSegment.point)) {
        path.closePath();
      }

      path.reduce({ simplify: false });

      const ring = { id: count++, path, piece, subpath };

      if (path.closed && path.segments.length) {
        const vertices = cutVertices(path);
        const bucket = candidates.get(vertices.length) ?? [];
        const previous = bucket.find((candidate) => sameCut(vertices, candidate.vertices))?.ring;

        if (previous) {
          duplicates.set(previous, [...(duplicates.get(previous) ?? []), ring]);
          continue;
        }

        bucket.push({ ring, vertices });
        candidates.set(vertices.length, bucket);
      }

      rings.push(ring);
    }
  }

  return { count, duplicates, rings };
}

export function inspect(pieces: Piece[]): Inspection {
  const { duplicates, rings } = readContours(pieces);

  if (rings.some(({ path }) => !path.closed)) {
    const faces = closedFaces(rings);

    if (faces && faces.length && [...duplicates.keys()].every((ring) => faces.includes(ring))) {
      return analyze(faces, duplicates, new Set(faces.filter((face) => !rings.includes(face))));
    }
  }

  return analyze(rings, duplicates);
}

export function issues(scene: Inspection, main: number, limit: number) {
  return (scene.findings.get(main) ?? [])
    .filter(({ distance, kind }) => kind === 'duplicate' || kind === 'island' || distance < limit - 1e-6)
    .sort(
      (a, b) =>
        Number(b.kind === 'duplicate') - Number(a.kind === 'duplicate') ||
        Number(b.kind === 'island') - Number(a.kind === 'island') ||
        Number(b.kind === 'margin') - Number(a.kind === 'margin') ||
        a.distance - b.distance,
    );
}

// Remove a full-width strip from the annular cutout. Both long edges must
// enter the island. Reject narrow tips and accidental extra openings.
function connect(island: paper.Path, hole: paper.Path, width: number) {
  const x = island.bounds.center.x;
  const top = hole.bounds.top - 1;
  const ray = new paper.Path({
    insert: false,
    segments: [
      [x, top],
      [x, island.bounds.bottom + 1],
    ],
  });
  const hit = ray.getIntersections(island)[0];

  if (!hit) return null;

  const y = Math.min(hit.point.y + width, island.bounds.center.y);
  const strip = new paper.Path({
    closed: true,
    insert: false,
    segments: [
      [x - width / 2, top],
      [x + width / 2, top],
      [x + width / 2, y],
      [x - width / 2, y],
    ],
  });

  if (
    !island.contains(strip.lastSegment.point) ||
    !island.contains(strip.segments[2].point) ||
    strip.getIntersections(island).length !== 2 ||
    strip.getIntersections(hole).length !== 2
  ) {
    return null;
  }

  const opening = hole.subtract(island, { insert: false }).subtract(strip, { insert: false });

  return opening instanceof paper.Path && opening.closed ? opening : null;
}

/** Re-measure the entire draft before offering it. A hole move must preserve
 * its containment, clear the chosen gap and avoid creating other thin areas. */
export function fix(scene: Inspection, finding: Finding, limit: number): Inspection | null {
  if (scene.duplicates.size || scene.reconstructed) return null;

  const { distance, from, kind, other, source, to } = finding;
  const bridge = kind === 'island';

  if (children(scene, source).length || !Number.isFinite(limit) || limit < 0.1 || limit > 10) return null;

  if (bridge && (source.piece.layer !== other.piece.layer || children(scene, other).length !== 1)) return null;

  if (!bridge && distance >= limit) return null;

  try {
    const path = bridge ? connect(source.path, other.path, limit) : source.path.clone({ insert: false });

    if (!path) return null;

    if (!bridge) path.translate(from.subtract(to).normalize(limit - distance + 2 * tolerance));

    const changed = bridge ? other : source;
    const rings = scene.rings
      .filter((ring) => !bridge || ring !== source)
      .map((ring) => (ring === changed ? { ...ring, path } : ring));
    const next = analyze(rings);

    if (rings.some(({ id }) => scene.parents.get(id) !== next.parents.get(id))) return null;

    for (const [id, checks] of next.findings) {
      const previous = new Map(scene.findings.get(id)!.map((check) => [check.key, check.distance]));

      for (const check of checks) {
        const min = check.key === finding.key ? limit : Math.min(previous.get(check.key) ?? limit, limit);

        if (check.kind !== 'island' && check.distance < min - 1e-6) return null;
      }
    }

    return next;
  } catch {
    return null;
  }
}

export function changes(original: Inspection, draft: Inspection) {
  if (original.duplicates.size || original.reconstructed) return {};

  const owners = new Set(original.rings.filter((ring) => !draft.rings.includes(ring)).map((ring) => ring.piece));

  return Object.fromEntries(
    [...owners].map((piece) => [
      piece.id,
      draft.rings
        .filter((ring) => ring.piece === piece)
        .map((ring) => ring.path.pathData)
        .join(' '),
    ]),
  );
}
