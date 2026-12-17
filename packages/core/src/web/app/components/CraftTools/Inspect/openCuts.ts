import paper from 'paper';

import type { Ring } from './geometry';

export interface OpenFix {
  edits: Map<Ring, string>;
  from: string;
  kind: 'close' | 'trim';
  removed: string;
  size: number;
  to: string;
  x: number;
  y: number;
}

const limit = 0.1; // mm, for a proposed edit only. Never close a gap during face tracing.
const sameLayer = (a: Ring, b: Ring) => a.piece.layer === b.piece.layer && a.piece.group === b.piece.group;
const inBudget = (rings: Ring[]) =>
  rings.length <= 128 &&
  rings.every(({ path }) => path.curves.length > 0) &&
  rings.reduce((n, r) => n + r.path.segments.length, 0) <= 1600;
// The canvas reader resolves to 1e-6 mm. Keep only roundoff-sized differences
// from summing SVG relative commands at an otherwise identical vertex.
const vertexKey = (p: paper.Point) => p.x.toFixed(11) + ',' + p.y.toFixed(11);
const xy = (p: paper.Point) => `${p.x} ${p.y}`;

// A position is a curve index plus a Bézier parameter. Emit the original
// control points for every unaffected curve, without relative rounding.
function section(path: paper.Path, start = 0, stop = path.curves.length) {
  let d = '';

  for (let i = Math.floor(start); i < stop; i++) {
    const curve = path.curves[i];
    const part = i >= start && i + 1 <= stop ? curve : curve.getPart(Math.max(0, start - i), Math.min(1, stop - i));

    if (!d) d = 'M' + xy(part.point1);

    d += curve.hasHandles() ? 'C' + part.values.slice(2).join(' ') : 'L' + xy(part.point2);
  }

  return d;
}

interface Tip {
  first: boolean;
  point: paper.Point;
  ring: Ring;
}

function target(tip: Tip, rings: Ring[]) {
  const { first, point, ring } = tip;
  const opposite = first ? ring.path.lastSegment.point : ring.path.firstSegment.point;
  const nearby = rings.filter((r) => {
    if (r === ring) return opposite.isClose(point, limit);

    if (!r.path.bounds.expand(2 * limit).contains(point)) return false;

    return r.path.getNearestPoint(point).isClose(point, limit);
  });

  if (nearby.length !== 1 || !sameLayer(ring, nearby[0])) return null;

  return nearby[0];
}

function propose(tip: Tip, rings: Ring[]): null | OpenFix {
  const { first, point, ring } = tip;
  const { path } = ring;
  const other = target(tip, rings);

  if (!other || path.length <= 2 * limit || path.getIntersections(path).length) return null;

  const opposite = first ? path.lastSegment.point : path.firstSegment.point;
  const neighbor = other.path;
  const hits = other === ring ? [] : path.getIntersections(neighbor);
  const near = hits.filter((h) => point.isClose(h.point, limit));

  if (near.length > 1 || hits.some((h) => h.hasOverlap())) return null;

  const end = near[0]?.point ?? (other === ring ? opposite : neighbor.getNearestPoint(point));
  const size = point.getDistance(end);

  if (!(size > 1e-8 && size <= limit)) return null;

  const context = other === ring ? '' : neighbor.pathData;
  const from = section(path);
  const center = point.add(end).divide(2);
  let d: string;
  let removed: string;
  const kind = near.length ? 'trim' : 'close';

  if (near.length) {
    const hit = near[0];
    const pos = hit.index + hit.time;

    if ((first ? hit.offset : path.length - hit.offset) > limit || (!endpoint(hit.intersection) && !hit.isCrossing())) {
      return null;
    }

    d = first ? section(path, pos) : section(path, 0, pos);
    removed = first ? section(path, 0, pos) : section(path, pos);
  } else {
    // Never attach to the middle of an unrelated passing cut.
    if (other !== ring && neighbor.closed) {
      // Only extend a divider directly into its existing rim, never bridge
      // sideways to an unrelated nearby outline.
      const tangent = path.getTangentAt(first ? 0 : path.length);
      const direction = end.subtract(point).normalize();

      if (!tangent || tangent.dot(direction) * (first ? -1 : 1) < 0.999 || !hits.length) return null;
    } else if (other !== ring) {
      const atStart = neighbor.firstSegment.point.equals(end);

      if (
        (!atStart && !neighbor.lastSegment.point.equals(end)) ||
        target({ first: atStart, point: end, ring: other }, rings) !== ring
      ) {
        return null;
      }
    }

    const bridge = new paper.Path({ insert: false, segments: [point, end] });

    if (
      rings.some((r) =>
        bridge
          .getIntersections(r.path)
          .some((h) => h.hasOverlap() || (!h.point.isClose(point, 1e-8) && !h.point.isClose(end, 1e-8))),
      )
    ) {
      return null;
    }

    d = other === ring ? from + 'Z' : first ? 'M' + xy(end) + 'L' + from.slice(1) : from + 'L' + xy(end);
    removed = 'M' + xy(point) + 'L' + xy(end);
  }

  if (!d || !removed) return null;

  return {
    edits: new Map([[ring, d]]),
    from: from + context,
    kind,
    removed,
    size,
    to: d + context,
    x: center.x,
    y: center.y,
  };
}

export function openFixes(rings: Ring[]): OpenFix[] {
  if (!inBudget(rings)) return [];

  const tips = rings
    .filter((r) => !r.path.closed && r.path.curves.length)
    .flatMap((ring) => [
      { first: true, point: ring.path.firstSegment.point, ring },
      { first: false, point: ring.path.lastSegment.point, ring },
    ]);
  const fixes: OpenFix[] = [];
  const used = new Set<Ring>();
  const joined = new Set<string>();
  const candidates = tips.map((tip) => ({ fix: propose(tip, rings), tip }));

  // Give overruns their own ring first. Either end may carry a gap repair,
  // so use the free side, and never emit two rewrites of one ring.
  for (const kind of ['trim', 'close']) {
    for (const { fix, tip } of candidates) {
      if (!fix || fix.kind !== kind || used.has(tip.ring)) continue;

      const key = `${fix.x},${fix.y}`;

      if (joined.has(key)) continue;

      used.add(tip.ring);
      joined.add(key);
      fixes.push(fix);
    }
  }

  return fixes;
}

// Keep the actual intersections. Apart from an exact common endpoint, two
// paths share a vertex only when Paper finds a hit between the curves.
interface Vertex {
  out: Half[];
  point: paper.Point;
}
interface Half {
  angle: number;
  curve: paper.Curve;
  from: Vertex;
  ring: Ring;
  twin: Half;
}

function endpoint(hit: paper.CurveLocation) {
  if (hit.time === 0) return hit.curve.point1;

  if (hit.time === 1) return hit.curve.point2;

  return null;
}

function intersections(rings: Ring[]) {
  const affected = new Set(rings.filter((r) => !r.path.closed));
  const marks = new Map<paper.Curve, Map<number, paper.Point>>();
  let budget = 512;

  for (const [i, a] of rings.entries()) {
    for (const b of rings.slice(0, i)) {
      if ((a.path.closed && b.path.closed) || !a.path.bounds.expand(1e-6).intersects(b.path.bounds)) continue;

      const hits = a.path.getIntersections(b.path);

      for (const h of hits) {
        const k = h.intersection;
        const p = endpoint(h);
        const q = endpoint(k);

        if (
          --budget < 0 ||
          !sameLayer(a, b) ||
          h.hasOverlap() ||
          (p && q && vertexKey(p) !== vertexKey(q)) ||
          (!p && !q && !h.isCrossing())
        ) {
          return null;
        }

        affected.add(a);
        affected.add(b);

        const point = p ?? q ?? h.point;

        for (const hit of [h, k]) {
          if (endpoint(hit)) continue;

          if (!hit.curve.getPointAtTime(hit.time).isClose(point, 1e-8)) return null;

          const cuts = marks.get(hit.curve) ?? new Map<number, paper.Point>();

          cuts.set(hit.time, point);
          marks.set(hit.curve, cuts);
        }
      }

      // Paper can omit a Bézier endpoint on a straight edge. Verify that
      // the endpoint itself lies on the other curve before splitting it.
      for (const [source, target] of [
        [a, b],
        [b, a],
      ]) {
        if (source.path.closed) continue;

        for (const { point } of [source.path.firstSegment, source.path.lastSegment]) {
          if (hits.some((h) => h.point.isClose(point, 1e-8))) continue;

          const location = target.path.getLocationOf(point);

          if (!location || !location.curve.getPointAtTime(location.time).isClose(point, 1e-10)) continue;

          if (--budget < 0 || !sameLayer(source, target)) return null;

          affected.add(target);

          if (endpoint(location)) continue;

          const cuts = marks.get(location.curve) ?? new Map<number, paper.Point>();

          cuts.set(location.time, point);
          marks.set(location.curve, cuts);
        }
      }
    }
  }

  for (const r of affected) {
    if (!r.path.curves.length || r.path.getIntersections(r.path).length) return null;

    if (
      r.path.closed &&
      rings.some((b) => r !== b && affected.has(b) && b.path.closed && r.path.getIntersections(b.path).length)
    ) {
      return null;
    }
  }

  return { affected, marks };
}

// Walk the half-edges of a planar drawing. The opposite side of a divider
// belongs to the neighbouring face, but there is only one physical cut.
export function closedFaces(rings: Ring[]): null | Ring[] {
  if (!inBudget(rings)) return null;

  const result = intersections(rings);

  if (!result) return null;

  const { affected, marks } = result;
  const vertices = new Map<string, Vertex>();

  function vertex(point: paper.Point): Vertex {
    const key = vertexKey(point);
    const node = vertices.get(key) ?? { out: [], point };

    vertices.set(key, node);

    return node;
  }

  const halves: Half[] = [];
  const half = (from: Vertex, curve: paper.Curve, ring: Ring): Half => {
    const h = { angle: curve.getTangentAtTime(0).angle, curve, from, ring } as Half;

    from.out.push(h);
    halves.push(h);

    return h;
  };

  for (const ring of affected) {
    for (const curve of ring.path.curves) {
      const stops = Array.from(marks.get(curve) ?? []).sort(([a], [b]) => a - b);
      let from = vertex(curve.point1);
      let t = 0;

      stops.push([1, curve.point2]);
      for (const [end, p] of stops) {
        const to = vertex(p);
        const part = curve.getPart(t, end);

        if (from === to || !part.length) return null;

        const f = half(from, part, ring);
        const b = half(to, part.reversed(), ring);

        f.twin = b;
        b.twin = f;
        from = to;
        t = end;
      }
    }
  }

  for (const { out } of vertices.values()) {
    if (out.length < 2 || out.length > 16 || out.some((edge) => !sameLayer(edge.ring, out[0].ring))) return null;

    out.sort((a, b) => a.angle - b.angle);

    if (
      out.some(
        ({ angle }, i) =>
          !Number.isFinite(angle) || (angle - out[(i + out.length - 1) % out.length].angle + 360) % 360 < 1e-6,
      )
    ) {
      return null;
    }
  }

  const faces = rings.filter((r) => !affected.has(r));
  const seen = new Set<Half>();
  const covered = new Set<Half>();
  const used = new Set(faces.map((r) => r.id));
  let id = Math.max(-1, ...rings.map((r) => r.id)) + 1;

  for (const start of halves) {
    if (seen.has(start)) continue;

    const cycle: Half[] = [];
    const visited = new Set<Vertex>();
    let h = start;

    do {
      if (seen.has(h) || visited.has(h.from)) return null;

      seen.add(h);
      visited.add(h.from);
      cycle.push(h);

      const { out } = h.twin.from;

      h = out[(out.indexOf(h.twin) + out.length - 1) % out.length];
    } while (h !== start);

    const segments = cycle.map(
      (edge, i) =>
        new paper.Segment(
          edge.from.point,
          cycle[(i + cycle.length - 1) % cycle.length].curve.handle2,
          edge.curve.handle1,
        ),
    );
    const path = new paper.Path({ closed: true, insert: false, segments });

    if (!Number.isFinite(path.area) || Math.abs(path.area) < 0.001) return null;

    if (path.area < 0) continue; // unbounded side of the component

    if (faces.length >= 128) return null;

    const owner = cycle.find((edge) => !used.has(edge.ring.id))?.ring ?? start.ring;
    const faceId = used.has(owner.id) ? id++ : owner.id;

    used.add(faceId);
    faces.push({ ...owner, id: faceId, path });
    for (const edge of cycle) covered.add(edge);
  }

  return halves.every((edge) => covered.has(edge) || covered.has(edge.twin)) ? faces : null;
}
