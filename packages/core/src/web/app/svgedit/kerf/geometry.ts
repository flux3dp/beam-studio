import paper from 'paper';

import getClipperLib from '@core/helpers/clipper/getClipperLib';

import { KerfError } from './error';

interface Vertex {
  X: number;
  Y: number;
}

type Ring = Vertex[];

interface Edge {
  a: Vertex;
  b: Vertex;
  index: number;
  maxX: number;
  maxY: number;
  minX: number;
  minY: number;
  ring: Ring;
}

// One integer step is 0.0001 mm. Keep cross products inside JS safe integer precision.
const scale = 1000;
const equal = (a: Vertex, b: Vertex) => a.X === b.X && a.Y === b.Y;
const side = ({ a, b }: Edge, p: Vertex) => Math.sign((b.X - a.X) * (p.Y - a.Y) - (b.Y - a.Y) * (p.X - a.X));

function vertices(path: paper.Path): Ring {
  // The caller supplied a detached path transformed to bed coordinates.
  path.flatten(0.01);

  const ring: Ring = [];

  for (const { point } of path.segments) {
    const X = Math.round(point.x * scale);
    const Y = Math.round(point.y * scale);

    if (!(Math.max(Math.abs(X), Math.abs(Y)) <= 30_000_000)) throw new KerfError();

    if (!ring.length || !equal(ring[ring.length - 1], { X, Y })) ring.push({ X, Y });
  }

  if (ring.length > 1 && equal(ring[0], ring[ring.length - 1])) ring.pop();

  return ring;
}

// Reject touching, crossing and retraced segments. Clipper's polygon union would otherwise
// silently merge neighboring parts, or keep only a fragment of a self-intersecting cut.
function validateEdges(rings: Ring[]) {
  const edges: Edge[] = [];

  for (const ring of rings) {
    if (ring.length < 3) throw new KerfError();

    if (edges.length + ring.length > 100_000) throw new KerfError('kerf_unsupported');

    for (const [index, a] of ring.entries()) {
      const b = ring[(index + 1) % ring.length];

      edges.push({
        a,
        b,
        index,
        maxX: Math.max(a.X, b.X),
        maxY: Math.max(a.Y, b.Y),
        minX: Math.min(a.X, b.X),
        minY: Math.min(a.Y, b.Y),
        ring,
      });
    }
  }

  const active = new Set<Edge>();
  let budget = 5_000_000;

  for (const edge of edges.sort((a, b) => a.minX - b.minX)) {
    for (const other of active) {
      if (--budget < 0) throw new KerfError('kerf_unsupported');

      if (other.maxX < edge.minX) {
        active.delete(other);
        continue;
      }

      if (other.maxY < edge.minY || other.minY > edge.maxY) continue;

      const gap = Math.abs(edge.index - other.index);

      if (edge.ring === other.ring && (gap === 1 || gap === edge.ring.length - 1)) {
        const { a, b } = edge;
        const p = equal(a, other.b) ? other.a : other.b;
        const joint = equal(a, other.b) ? a : b;

        if (
          side(edge, p) === 0 &&
          (p.X - joint.X) * (a.X + b.X - 2 * joint.X) + (p.Y - joint.Y) * (a.Y + b.Y - 2 * joint.Y) >= 0
        ) {
          throw new KerfError();
        }

        continue;
      }

      if (side(edge, other.a) * side(edge, other.b) <= 0 && side(other, edge.a) * side(other, edge.b) <= 0) {
        throw new KerfError();
      }
    }
    active.add(edge);
  }
}

// With all boundary contacts excluded, one point determines containment unambiguously.
function containers(rings: Ring[]): number[][] {
  validateEdges(rings);

  const { Clipper } = getClipperLib();
  const bounds = rings.map((ring) => {
    const box = { bottom: -Infinity, left: Infinity, right: -Infinity, top: Infinity };

    for (const { X, Y } of ring) {
      box.left = Math.min(box.left, X);
      box.right = Math.max(box.right, X);
      box.bottom = Math.max(box.bottom, Y);
      box.top = Math.min(box.top, Y);
    }

    return box;
  });
  let budget = 10_000_000;

  return rings.map((ring, i) => {
    const parents: number[] = [];
    const box = bounds[i];

    bounds.forEach(({ bottom, left, right, top }, j) => {
      if (i === j || box.left < left || box.right > right || box.top < top || box.bottom > bottom) return;

      budget -= rings[j].length;

      if (budget < 0) throw new KerfError('kerf_unsupported');

      if (Clipper.PointInPolygon(ring[0], rings[j]) === 1) parents.push(j);
    });

    return parents;
  });
}

/** Offset one laser layer as a unit. Input and output are detached paths in bed units (10/mm). */
export function offsetContours(paths: paper.Path[], widthMM: number): paper.Point[][] {
  if (!Number.isFinite(widthMM) || widthMM <= 0 || widthMM > 100 || paths.length > 3000) {
    throw new KerfError('kerf_unsupported');
  }

  const lib = getClipperLib();
  const rings = paths.map(vertices);
  const parents = containers(rings);
  const result = rings.map((ring, index) => {
    const distance = (parents[index].length % 2 ? -1 : 1) * widthMM * 5 * scale;
    const offset = new lib.ClipperOffset(4);
    const output: Ring[] = [];
    const area = Math.abs(lib.Clipper.Area(ring));

    if (!area) throw new KerfError();

    offset.AddPath(ring, lib.JoinType.jtMiter, lib.EndType.etClosedPolygon);
    offset.Execute(output, distance);

    if (output.length !== 1 || (Math.abs(lib.Clipper.Area(output[0])) - area) * distance <= 0) {
      throw new KerfError();
    }

    const points = output[0];

    // Keep winding and start corner stable, in particular for downstream dashed cuts.
    if (lib.Clipper.Orientation(points) !== lib.Clipper.Orientation(ring)) points.reverse();

    const dist = (p: Vertex) => (p.X - ring[0].X) ** 2 + (p.Y - ring[0].Y) ** 2;
    const start = points.reduce((best, p, i) => (dist(p) < dist(points[best]) ? i : best), 0);

    return points.slice(start).concat(points.slice(0, start));
  });

  containers(result).forEach((after, i) => {
    if (after.length !== parents[i].length || after.some((id, j) => id !== parents[i][j])) throw new KerfError();
  });

  return result.map((ring) => ring.map(({ X, Y }) => new paper.Point(X / scale, Y / scale)));
}
