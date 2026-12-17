import constant from '@core/app/actions/beambox/constant';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import type { IPathNodePoint, ISegment, ISVGPath } from '@core/interfaces/ISVGPath';

import { editableStraightPath, solidOutline } from './straightEdits';

const hasLength = (seg: ISegment) =>
  seg.type === 4 &&
  seg.startPoint &&
  seg.endPoint &&
  (seg.startPoint.x !== seg.endPoint.x || seg.startPoint.y !== seg.endPoint.y);

export function removableLine(path: ISVGPath): ISegment | null {
  if (!editableStraightPath(path) || path.selected_pts.length !== 2) return null;

  const [a, b] = path.selected_pts.map((i) => path.nodePoints[i]);

  if (!a || !b || a === b) return null;

  const line = a.nextSeg?.endPoint === b ? a.nextSeg : b.nextSeg?.endPoint === a ? b.nextSeg : null;

  if (!line || !hasLength(line) || !solidOutline(path.elem)) return null;

  // Look only at this contour, in path order. A close command or a curve disqualifies it.
  const { segs } = path;
  let left = false;
  let right = false;

  let first = line.startPoint;
  let last = line.endPoint;

  for (let i = line.index - 1; i >= 0 && segs[i].type !== 2; i--) {
    first = segs[i].startPoint;

    if (segs[i].type !== 4) return null;

    if (hasLength(segs[i])) left = true;
  }
  for (let i = line.index + 1; i < segs.length && segs[i].type !== 2; i++) {
    last = segs[i].endPoint;

    if (segs[i].type !== 4) return null;

    if (hasLength(segs[i])) right = true;
  }

  if (!first || !last || (first.x === last.x && first.y === last.y)) return null;

  return left && right ? line : null;
}

type Axis = 'x' | 'y';
type Point = { x: number; y: number };

const straightNode = (point: IPathNodePoint) =>
  point &&
  (point.prevSeg || point.nextSeg) &&
  (!point.prevSeg || point.prevSeg.type === 4) &&
  (!point.nextSeg || point.nextSeg.type === 4);

const equal = (a: number, b: number) => Math.abs(a - b) < 1e-9;

export function nodePosition(path: ISVGPath) {
  if (!editableStraightPath(path) || !path.selected_pts.length) return null;

  const points = path.selected_pts.map((index) => path.nodePoints[index]);

  if (!points.every(straightNode)) return null;

  // A single node can still be edited on a mixed path. Batch edits require one straight contour.
  if (points.length > 1) {
    const layer = path.elem.closest('g.layer');

    if (
      (layer && layer !== path.elem.parentElement) ||
      path.elem.closest('[data-group-ids]') ||
      new Set(points).size !== points.length ||
      path.segs.some(({ type }, i) => i > 0 && type !== 4 && !(type === 1 && i === path.segs.length - 1))
    ) {
      return null;
    }
  }

  const { a, b, c, d, e, f } = matrixToCanvas(path.elem);
  const det = a * d - b * c;
  const nodes = points.map((point) => ({
    point,
    x: (a * point.x + c * point.y + e) / constant.dpmm,
    y: (b * point.x + d * point.y + f) / constant.dpmm,
  }));

  if (
    !Number.isFinite(det) ||
    Math.abs(det) < 1e-12 ||
    nodes.some(({ x, y }) => !Number.isFinite(x) || !Number.isFinite(y))
  ) {
    return null;
  }

  const shared = (axis: Axis) => (nodes.every((node) => equal(node[axis], nodes[0][axis])) ? nodes[0][axis] : null);

  return { a, b, c, d, det, nodes, path, source: path.elem.getAttribute('d'), x: shared('x'), y: shared('y') };
}

export type NodePosition = NonNullable<ReturnType<typeof nodePosition>>;

const side = (a: Point, b: Point, p: Point) => {
  const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);

  return equal(cross, 0) ? 0 : Math.sign(cross);
};

// Neighbors may meet at their joint but must not double back along the same edge.
const doublesBack = (a: Point, b: Point, c: Point) =>
  side(a, b, c) === 0 && (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) < 0;

function conflicts(position: NodePosition, moves: Map<IPathNodePoint, Point>, axis: Axis) {
  // Sweep along the unchanged canvas axis so a row of selected tips stays spread out.
  const project = (p: Point) =>
    axis === 'x' ? position.b * p.x + position.d * p.y : position.a * p.x + position.c * p.y;
  const edges = position.path.nodePoints.flatMap((point) => {
    if (!point.next) return [];

    const a = moves.get(point) ?? point;
    const b = moves.get(point.next) ?? point.next;

    const start = project(a);
    const end = project(b);

    return [{ a, b, changed: a !== point || b !== point.next, max: Math.max(start, end), min: Math.min(start, end) }];
  });

  edges.sort((first, second) => first.min - second.min);

  for (const [index, { a, b, changed, max }] of edges.entries()) {
    if (changed && equal(a.x, b.x) && equal(a.y, b.y)) return true;

    for (let i = index + 1; i < edges.length && edges[i].min <= max + 1e-9; i += 1) {
      if (!changed && !edges[i].changed) continue;

      const { a: c, b: d } = edges[i];

      if (b === c || a === d) {
        if (b === c ? doublesBack(a, b, d) : doublesBack(c, a, b)) return true;

        continue;
      }

      if (
        Math.max(a.x, b.x) < Math.min(c.x, d.x) ||
        Math.max(c.x, d.x) < Math.min(a.x, b.x) ||
        Math.max(a.y, b.y) < Math.min(c.y, d.y) ||
        Math.max(c.y, d.y) < Math.min(a.y, b.y)
      ) {
        continue;
      }

      if (side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0) return true;
    }
  }

  return false;
}

export function nodeMoves(position: NodePosition, axis: Axis, mm: number) {
  if (!Number.isFinite(mm)) return null;

  const { a, b, c, d, det, nodes } = position;
  const moves = new Map<IPathNodePoint, Point>();

  for (const node of nodes) {
    if (equal(node[axis], mm)) continue;

    // Invert each displacement separately to hold the other canvas coordinate fixed.
    const delta = ((mm - node[axis]) * constant.dpmm) / det;
    const x = node.point.x + (axis === 'x' ? d : -c) * delta;
    const y = node.point.y + (axis === 'x' ? -b : a) * delta;

    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;

    moves.set(node.point, { x, y });
  }

  return nodes.length > 1 && moves.size && conflicts(position, moves, axis) ? null : moves;
}

export function reposition(path: ISVGPath, previous: NodePosition, axis: Axis, mm: number): null | string {
  const current = nodePosition(path);

  if (
    !current ||
    current.source !== previous.source ||
    // Scaling perpendicular to a row of anchors can leave every displayed
    // coordinate unchanged while changing the inverse displacement.
    current.a !== previous.a ||
    current.b !== previous.b ||
    current.c !== previous.c ||
    current.d !== previous.d ||
    current.nodes.length !== previous.nodes.length ||
    current.nodes.some(({ point, x, y }, i) => {
      const start = previous.nodes[i];

      return start.point !== point || start.x !== x || start.y !== y;
    })
  ) {
    return null;
  }

  const moves = nodeMoves(current, axis, mm);

  if (!moves?.size) return null;

  // A closed start node owns both M and the explicit return L.
  return path.segs
    .map((seg) => {
      const move = seg.endPoint && moves.get(seg.endPoint);

      return move && (seg.type === 2 || seg.type === 4)
        ? (seg.type === 2 ? 'M' : 'L') + move.x + ' ' + move.y
        : seg.item._asPathString();
    })
    .join(' ');
}
