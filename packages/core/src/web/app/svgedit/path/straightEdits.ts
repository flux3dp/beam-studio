import constant from '@core/app/actions/beambox/constant';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import { cornerAttribute } from '@core/app/svgedit/vertexCorners/model';
import type { IPathNodePoint, ISegment, ISVGPath } from '@core/interfaces/ISVGPath';

import type Path from './Path';
import { selectedSegment } from './selectedPair';

type Point = { x: number; y: number };

interface Frame {
  d: string;
  matrix: DOMMatrix;
  nodeTypes: null | string;
  segInfo: null | string;
}

export interface CutTarget extends Frame {
  end: Point;
  segment: ISegment;
  start: Point;
}

export interface PositionTarget extends Frame {
  node: IPathNodePoint;
  position: Point;
}

export function sameFrame(a: Frame, b: Frame) {
  return (
    a.d === b.d &&
    a.nodeTypes === b.nodeTypes &&
    a.segInfo === b.segInfo &&
    (['a', 'b', 'c', 'd', 'e', 'f'] as const).every((key) => a.matrix[key] === b.matrix[key])
  );
}

export function editableStraightPath({ elem, selectedControlPoint }: ISVGPath): boolean {
  return (
    elem.isConnected &&
    !selectedControlPoint &&
    !elem.hasAttribute(cornerAttribute) &&
    !elem.closest(
      '[data-lock="true"],.lock,[data-stl],[data-np="1"],[data-textpath-g],[data-text-guide],[data-tabs],[data-tempgroup],[data-code],[data-props],[data-params-label]',
    )
  );
}

// The node editor already expanded relative commands, H/V, and the implicit edge before Z.
function straightContour(path: Path, allowClosed: boolean): Frame | null {
  const { elem, lastD: d, segs } = path;

  if (!d || elem.getAttribute('d') !== d || !editableStraightPath(path) || segs.length < 2 || segs[0].type !== 2) {
    return null;
  }

  const closed = segs.at(-1)?.type === 1;

  if (closed && (!allowClosed || path.nodePoints.length < 3)) return null;

  for (let i = 1; i < segs.length - Number(closed); i++) {
    if (segs[i].type !== 4) return null;
  }

  const matrix = matrixToCanvas(elem);
  const det = matrix.a * matrix.d - matrix.b * matrix.c;

  if (!det || !Number.isFinite(det)) return null;

  return { d, matrix, nodeTypes: elem.getAttribute('data-nodeTypes'), segInfo: elem.getAttribute('data-segInfo') };
}

export function solidOutline(elem: SVGPathElement): boolean {
  const style = getComputedStyle(elem);
  const fill = style.fill || elem.getAttribute('fill');

  if (fill !== 'none' || style.stroke?.startsWith('url(') || style.stroke === 'none') return false;

  for (let node: Element | null = elem; node && node.id !== 'svgcontent'; node = node.parentElement) {
    const paint = node === elem ? style : getComputedStyle(node);

    if (paint.display === 'none' || paint.visibility === 'hidden') return false;

    for (const name of [
      'stroke-dasharray',
      'filter',
      'mask',
      'clip-path',
      'marker-start',
      'marker-mid',
      'marker-end',
    ]) {
      const value = paint.getPropertyValue(name) || node.getAttribute(name);

      if (!value || value === 'none') continue;

      // The editor clips the whole layer to the current canvas.
      if (name === 'clip-path' && node.matches('g.layer') && value.replaceAll('"', '') === 'url(#scene_mask)') continue;

      return false;
    }
  }

  return true;
}

const canvasPoint = ({ a, b, c, d, e, f }: DOMMatrix, { x, y }: Point) => ({
  x: a * x + c * y + e,
  y: b * x + d * y + f,
});

const finitePoint = ({ x, y }: Point) => Number.isFinite(x) && Number.isFinite(y);

function validRemnant(nodes: IPathNodePoint[], first: number, last: number): boolean {
  // A lone end is omitted. Any retained run needs at least one nonzero edge.
  if (first === last) return true;

  for (let i = first + 1; i <= last; i++) {
    if (nodes[i].x !== nodes[first].x || nodes[i].y !== nodes[first].y) return true;
  }

  return false;
}

export function selectedCut(path: Path): CutTarget | null {
  const segment = selectedSegment(path);

  if (segment?.type !== 4 || !segment.startPoint || !segment.endPoint || path.nodePoints.length < 3) return null;

  const frame = straightContour(path, false);
  const first = path.nodePoints[0];
  const last = path.nodePoints.at(-1)!;

  // An imported outline can return to its start without an explicit Z.
  if (!frame || (first.x === last.x && first.y === last.y) || !solidOutline(path.elem)) return null;

  const { nodePoints } = path;
  const { index } = segment;

  if (!validRemnant(nodePoints, 0, index - 1) || !validRemnant(nodePoints, index, nodePoints.length - 1)) return null;

  const start = canvasPoint(frame.matrix, segment.startPoint);
  const end = canvasPoint(frame.matrix, segment.endPoint);

  return finitePoint(start) && finitePoint(end) ? { ...frame, end, segment, start } : null;
}

export function selectedPosition(path: Path): null | PositionTarget {
  if (path.selected_pts.length !== 1) return null;

  const node = path.nodePoints[path.selected_pts[0]];
  const frame = straightContour(path, true);

  if (!node || !frame) return null;

  const { x, y } = canvasPoint(frame.matrix, node);
  const position = { x: x / constant.dpmm, y: y / constant.dpmm };

  return finitePoint(position) ? { ...frame, node, position } : null;
}

export function cutAttributes(path: Path, target: CutTarget) {
  const current = selectedCut(path);

  if (!current || target.segment !== current.segment || !sameFrame(target, current)) return null;

  const edge = current.segment.index;
  const last = path.nodePoints.length - 1;
  // For a middle cut, the second endpoint starts a new subpath. At either end
  // drop the now isolated node and reindex all per-anchor metadata.
  const nodes = path.nodePoints.slice(edge === 1 ? 1 : 0, edge === last ? last : undefined);
  const d = nodes.map(({ index, x, y }, i) => `${!i || index === edge ? 'M' : 'L'}${x} ${y}`).join('');
  const types = Object.fromEntries(nodes.map(({ linkType }, i) => [i, linkType]));

  // Match the metadata saved on Done. This also lets undo restore absent attributes.
  return { d, 'data-nodeTypes': JSON.stringify(types), 'data-segInfo': '{}' };
}

export function positionedPath(path: Path, target: PositionTarget, mm: Point): null | string {
  const current = selectedPosition(path);

  if (!current || target.node !== current.node || !sameFrame(target, current) || !finitePoint(mm)) return null;

  const { matrix, node, position } = current;
  const dx = (mm.x - position.x) * constant.dpmm;
  const dy = (mm.y - position.y) * constant.dpmm;

  if (Math.hypot(dx, dy) < 1e-9) return null;

  // Invert a displacement, omitting translation. Preserve the exact unedited axis.
  const { a, b, c, d } = matrix;
  const det = a * d - b * c;
  const x = node.x + (d * dx - c * dy) / det;
  const y = node.y + (a * dy - b * dx) / det;

  if (!finitePoint({ x, y })) return null;

  // A closed contour's M and its final L share one endpoint in the grip graph.
  return path.segs
    .map((seg) => (seg.endPoint === node ? `${seg.type === 2 ? 'M' : 'L'}${x} ${y}` : seg.item._asPathString()))
    .join(' ');
}
