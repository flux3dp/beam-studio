import paper from 'paper';

import { type ContourError, isSelfIntersection } from './geometry';

const maxSize = 0.1; // mm
const point = (p: paper.Point) => `${p.x} ${p.y}`;

// Emit absolute coordinates at full precision. Paper's pathData rounds relative
// commands, which can move the seam of a very small loop.
function edge(curve: paper.Curve, from = 0, to = 1, end = curve.point2) {
  if (!curve.hasHandles()) return 'L' + point(end);

  const part = from === 0 && to === 1 ? curve : curve.getPart(from, to);

  return 'C' + part.values.slice(2, 6).join(' ') + ' ' + point(end);
}

function branch(d: string) {
  const path = new paper.Path({ insert: false, pathData: d });

  return { d, path, size: Math.max(path.bounds.width, path.bounds.height) };
}

export function trimMicroLoop(error: ContourError): null | { d: string; removed: string; size: number } {
  const { path } = error.ring;

  if (error.reason !== 'self' || !path.closed) return null;

  const hits = path.getIntersections(path).filter(isSelfIntersection);
  const hit = hits[0];

  if (hits.length !== 1 || hit.hasOverlap() || !hit.isCrossing()) return null;

  const cross = hit.point;
  const pair = hit.intersection;

  // Demand two interior curve parameters that evaluate to the reported point.
  // A shared vertex or tangency is not an unambiguous cut.
  if (
    !cross.isClose(error.point, 1e-8) ||
    Math.abs(hit.tangent.cross(pair.tangent)) < 1e-6 ||
    [hit, pair].some(
      ({ curve, time }) => time <= 1e-8 || time >= 1 - 1e-8 || !curve.getPointAtTime(time).isClose(cross, 1e-8),
    )
  ) {
    return null;
  }

  const [a, b] = [hit, pair].sort((u, v) => u.index - v.index || u.time - v.time);
  const run = (from: number, to?: number) =>
    path.curves
      .slice(from, to)
      .map((curve) => edge(curve))
      .join('');

  // Split both visits at the same point, traversing each subcurve once in
  // source order. The outside branch also preserves the original start.
  const outside = branch(
    'M' +
      point(path.firstSegment.point) +
      run(0, a.index) +
      edge(a.curve, 0, a.time, cross) +
      edge(b.curve, b.time) +
      run(b.index + 1) +
      'Z',
  );
  const inside = branch(
    'M' +
      point(cross) +
      (a.index === b.index
        ? edge(a.curve, a.time, b.time, cross)
        : edge(a.curve, a.time) + run(a.index + 1, b.index) + edge(b.curve, 0, b.time, cross)) +
      'Z',
  );
  const [loop, keep] = [inside, outside].sort((u, v) => u.size - v.size);

  if (
    loop.size > maxSize ||
    keep.size <= maxSize ||
    Math.abs(keep.path.area) < 0.001 ||
    Math.sign(keep.path.area) !== Math.sign(path.area) ||
    [loop, keep].some(
      ({ path: p }) =>
        !p.closed ||
        !Number.isFinite(p.area) ||
        Math.abs(p.area) < 1e-12 ||
        p.getIntersections(p).some(isSelfIntersection),
    )
  ) {
    return null;
  }

  return { d: keep.d, removed: loop.d, size: loop.size };
}
