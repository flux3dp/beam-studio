import { SVGPathData as SVG } from 'svg-pathdata';

import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import { svgLength } from '@core/app/svgedit/transform/svgLength';
import { hasRenderedTransform, renderedLocalMatrix } from '@core/app/svgedit/utils/renderedLocalMatrix';

interface Point {
  x: number;
  y: number;
}

export interface Segment {
  end: Point;
  start: Point;
}

const tolerance = 1e-4; // canvas units
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const at = ({ end, start }: Segment, t: number) => ({
  x: start.x + t * (end.x - start.x),
  y: start.y + t * (end.y - start.y),
});

function readLocal(element: SVGElement): null | Segment {
  if (element.localName === 'line') {
    const axes = ['x1', 'y1', 'x2', 'y2'];

    for (const key of axes) {
      const value = element.getAttribute(key)?.trim();

      if (value != null && !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(?:px|pt|pc|mm|cm|in|q)?$/i.test(value)) {
        return null;
      }
    }

    const [x1, y1, x2, y2] = axes.map((key) => svgLength(element, key));

    return { end: { x: x2, y: y2 }, start: { x: x1, y: y1 } };
  }

  const source = element.getAttribute('d');

  if (element.localName !== 'path' || !source || source.length > 512 || !/^[mlhv0-9e+.,\s-]+$/i.test(source)) {
    return null;
  }

  const commands = new SVG(source).toAbs().normalizeHVZ().commands;
  const [start, end] = commands;

  return commands.length === 2 && start.type === SVG.MOVE_TO && end.type === SVG.LINE_TO ? { end, start } : null;
}

function readSegment(element: SVGElement) {
  try {
    const local = readLocal(element);

    if (!local) return null;

    if (element.getAttribute('transform') && !(element as SVGGraphicsElement).transform?.baseVal.numberOfItems) {
      return null;
    }

    // The editable selection has no group transform. Honor the rendered
    // pivot for the individual line without reading layout for ordinary SVG.
    const localMatrix =
      hasRenderedTransform(element) || element.style.offsetPath ? renderedLocalMatrix(element) : undefined;
    const matrix = localMatrix ? matrixToCanvas(element.parentElement).multiply(localMatrix) : matrixToCanvas(element);
    const start = matrix.transformPoint(local.start);
    const end = matrix.transformPoint(local.end);
    const length = distance(start, end);
    const determinant = matrix.a * matrix.d - matrix.b * matrix.c;

    if (!Number.isFinite(length) || length <= tolerance || !Number.isFinite(determinant) || !determinant) return null;

    return { end, local, localMatrix, start };
  } catch {
    // A malformed import must not prevent other selection actions from rendering.
    return null;
  }
}

// Signed distance from a point to the supporting line, independent of segment length.
function side({ end, start }: Segment, point: Point) {
  const area = (end.x - start.x) * (point.y - start.y) - (end.y - start.y) * (point.x - start.x);
  const value = area / distance(start, end);

  return Math.abs(value) <= tolerance ? 0 : value;
}

export function planTrim(elements: SVGElement[]) {
  if (elements.length !== 3) return null;

  const segments = elements.map(readSegment).filter((s) => s !== null);

  if (segments.length !== 3) return null;

  const crossings: number[][] = [[], [], []];

  for (const [i, j] of [
    [0, 1],
    [1, 2],
    [2, 0],
  ]) {
    const a = segments[i];
    const b = segments[j];
    const a0 = side(b, a.start);
    const a1 = side(b, a.end);
    const b0 = side(a, b.start);
    const b1 = side(a, b.end);

    if (a0 * a1 > 0 || b0 * b1 > 0) continue;

    if (!(a0 * a1 < 0 && b0 * b1 < 0)) return null; // endpoint contact or collinear

    crossings[i].push(a0 / (a0 - a1));
    crossings[j].push(b0 / (b0 - b1));
  }

  const target = crossings.findIndex((hits) => hits.length === 2);

  if (target < 0 || crossings.some((hits, i) => i !== target && hits.length !== 1)) return null;

  const line = segments[target];
  const [first, last] = crossings[target].sort((a, b) => a - b);
  const removed = { end: at(line, last), start: at(line, first) };
  const length = distance(removed.start, removed.end);

  if (!Number.isFinite(length) || length <= tolerance) return null;

  return {
    first: { end: at(line.local, first), start: line.local.start },
    last: { end: line.local.end, start: at(line.local, last) },
    length,
    localMatrix: line.localMatrix,
    removed,
    retained: [
      ...segments.filter((_, i) => i !== target),
      { end: removed.start, start: line.start },
      { end: line.end, start: removed.end },
    ],
    target: elements[target],
  };
}
