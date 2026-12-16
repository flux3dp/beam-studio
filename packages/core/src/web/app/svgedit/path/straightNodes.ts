import constant from '@core/app/actions/beambox/constant';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import { cornerAttribute } from '@core/app/svgedit/vertexCorners/model';
import type { ISegment, ISVGPath } from '@core/interfaces/ISVGPath';

const editable = (path: ISVGPath) =>
  path.elem.isConnected && !path.selectedControlPoint && !path.elem.hasAttribute(cornerAttribute);

const hasLength = (seg: ISegment) =>
  seg.type === 4 &&
  seg.startPoint &&
  seg.endPoint &&
  (seg.startPoint.x !== seg.endPoint.x || seg.startPoint.y !== seg.endPoint.y);

export function removableLine(path: ISVGPath): ISegment | null {
  if (!editable(path) || path.selected_pts.length !== 2) return null;

  const [a, b] = path.selected_pts.map((i) => path.nodePoints[i]);

  if (!a || !b || a === b) return null;

  const line = a.nextSeg?.endPoint === b ? a.nextSeg : b.nextSeg?.endPoint === a ? b.nextSeg : null;

  if (!line || !hasLength(line)) return null;

  // Look only at this contour, in path order. A close command or a curve disqualifies it.
  const { segs } = path;
  let left = false;
  let right = false;

  for (let i = line.index - 1; i >= 0 && segs[i].type !== 2; i--) {
    if (segs[i].type !== 4) return null;

    if (hasLength(segs[i])) left = true;
  }
  for (let i = line.index + 1; i < segs.length && segs[i].type !== 2; i++) {
    if (segs[i].type !== 4) return null;

    if (hasLength(segs[i])) right = true;
  }

  return left && right ? line : null;
}

export function nodePosition(path: ISVGPath) {
  if (!editable(path) || path.selected_pts.length !== 1) return null;

  const point = path.nodePoints[path.selected_pts[0]];

  if (
    !point ||
    (!point.prevSeg && !point.nextSeg) ||
    (point.prevSeg && point.prevSeg.type !== 4) ||
    (point.nextSeg && point.nextSeg.type !== 4)
  ) {
    return null;
  }

  const { a, b, c, d, e, f } = matrixToCanvas(path.elem);
  const det = a * d - b * c;
  const x = (a * point.x + c * point.y + e) / constant.dpmm;
  const y = (b * point.x + d * point.y + f) / constant.dpmm;

  if (![x, y, det].every(Number.isFinite) || Math.abs(det) < 1e-12) return null;

  return { a, b, c, d, det, point, x, y };
}

export type NodePosition = NonNullable<ReturnType<typeof nodePosition>>;

export function reposition(path: ISVGPath, previous: NodePosition, axis: 'x' | 'y', mm: number): null | string {
  const current = nodePosition(path);

  if (
    !current ||
    current.point !== previous.point ||
    current.x !== previous.x ||
    current.y !== previous.y ||
    !Number.isFinite(mm) ||
    current[axis] === mm
  ) {
    return null;
  }

  const { a, b, c, d, det, point } = current;
  // Invert the displacement, so entering one canvas coordinate keeps the other axis fixed.
  const delta = ((mm - current[axis]) * constant.dpmm) / det;
  const x = point.x + (axis === 'x' ? d : -c) * delta;
  const y = point.y + (axis === 'x' ? -b : a) * delta;

  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;

  // A closed start node owns both M and the explicit return L.
  return path.segs
    .map((seg) =>
      seg.endPoint === point && (seg.type === 2 || seg.type === 4)
        ? (seg.type === 2 ? 'M' : 'L') + x + ' ' + y
        : seg.item._asPathString(),
    )
    .join(' ');
}
