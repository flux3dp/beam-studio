import { SVGPathData as SVG } from 'svg-pathdata';

import { SELECTION_COLOR } from '@core/app/constants/canvasOverlay';
import history from '@core/app/svgedit/history/history';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import {
  hasRenderedTransform,
  placementAttributes,
  renderedLocalMatrix,
} from '@core/app/svgedit/utils/renderedLocalMatrix';
import { cornerAttribute, shapeModel, writeCorners } from '@core/app/svgedit/vertexCorners/model';
import {
  type Corner,
  type CornerModel,
  nodeEditPath,
  transformSource,
} from '@core/app/svgedit/vertexCorners/utils/geometry';
import { cssVariable } from '@core/helpers/designTokens';
import type ISVGPathElement from '@core/interfaces/ISVGPathElement';

type Point = { x: number; y: number };
type Command = InstanceType<typeof SVG>['commands'][number];
type Vertex = Command & Point & { corner?: Corner; nodeType?: number; quadSide?: number };
type Contour = { closed: boolean; points: Vertex[] };
export type PenEndpoint = Point & { contour: number; element: SVGPathElement; head: boolean; index: number };

const editable = (element: SVGPathElement) => {
  const layer = layerManager.getCurrentLayerElement();

  if (!element.isConnected || !layer || element.parentNode !== layer) return false;

  const visibility =
    element.style.visibility ||
    element.getAttribute('visibility') ||
    layer.style.visibility ||
    layer.getAttribute('visibility');
  const clip = element.style.clipPath || element.getAttribute('clip-path');

  // Continuing a clipped outline could hide the entire new segment.
  return (
    (!clip || clip === 'none') &&
    visibility !== 'hidden' &&
    visibility !== 'collapse' &&
    element.style.display !== 'none' &&
    Number.parseFloat(element.style.opacity || element.getAttribute('opacity') || '1') !== 0 &&
    !element.closest('.lock, [data-lock="true"], [display="none"], [data-group-ids], [data-text-guide]')
  );
};

const readInfo = (element: Element, attribute: string): Record<number, number> => {
  try {
    return (JSON.parse(element.getAttribute(attribute) ?? '{}') as null | Record<number, number>) ?? {};
  } catch {
    return {};
  }
};

// null is the common untransformed case. An unavailable matrix cannot be edited safely.
const matrixFor = (element: SVGPathElement, placement?: { local?: DOMMatrix }) => {
  if (!hasRenderedTransform(element)) return element.hasAttribute('transform') ? matrixToCanvas(element) : null;

  try {
    const local = renderedLocalMatrix(element);

    if (placement) placement.local = local;

    return matrixToCanvas(element.parentElement).multiply(local);
  } catch {
    return undefined;
  }
};

function readContours(element: SVGPathElement, model: CornerModel, mapping?: DOMMatrix | null): Contour[] {
  const source = mapping ? transformSource(model.source, mapping) : model.source;
  const commands = SVG.parse(nodeEditPath(source));
  const nodes = readInfo(element, 'data-nodeTypes');
  const controls = readInfo(element, 'data-segInfo');
  const contours: Contour[] = [];
  let index = 0;

  commands.forEach((command, i) => {
    if (command.type === SVG.MOVE_TO) contours.push({ closed: false, points: [] });

    const contour = contours.at(-1)!;

    if (command.type === SVG.CLOSE_PATH) {
      contour.closed = true;
    } else if ('x' in command && 'y' in command) {
      const point: Vertex = command;

      if (commands[i + 1]?.type !== SVG.CLOSE_PATH) {
        point.nodeType = nodes[index];
        point.corner = model.corners[index++];
      }

      if (point.type === SVG.QUAD_TO) point.quadSide = controls[i] || 0;

      contour.points.push(point);
    }
  });

  return contours;
}

export function endpointsOf(element: SVGPathElement): PenEndpoint[] {
  if (!editable(element)) return [];

  try {
    const model = shapeModel(element);

    // Traces often contain thousands of single, closed outlines. Avoid allocating
    // commands and reading per-node metadata for every one on the first hover.
    if (!model || /^\s*[mM][^mM]*[zZ]\s*$/.test(model.source)) return [];

    const matrix = matrixFor(element);
    const result: PenEndpoint[] = [];
    let index = 0;

    if (matrix === undefined || (matrix && !Number.isFinite(matrix.inverse().a))) return [];

    readContours(element, model).forEach(({ closed, points }, contour) => {
      if (!closed && points.length > 1) {
        for (const head of [true, false]) {
          const offset = head ? 0 : points.length - 1;
          const point = points[offset];
          const { x, y } = matrix?.transformPoint(point) ?? point;

          result.push({ contour, element, head, index: index + offset, x, y });
        }
      }

      index += points.length - Number(closed);
    });

    return result;
  } catch {
    // Imported artwork with incomplete path data must not prevent drawing elsewhere.
    return [];
  }
}

let cache: null | { ends: PenEndpoint[]; layer: SVGGElement; observer: MutationObserver } = null;
let marker: null | SVGGElement = null;

const icons = {
  close: 'M-4.5 0a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0 -9 0Z',
  extend: 'M-4 0H4M0 -4V4',
  join: 'M-1 -2L1 -4A3 3 0 0 1 5 0L3 2M1 2L-1 4A3 3 0 0 1 -5 0L-3 -2M-2 2L2 -2',
};

// Keep the badge outside the snap point. The existing toolbar live region announces
// Pen gestures, so moving repeatedly across the same handle needn't generate speech.
function showMarker(point: Point, zoom: number, action: keyof typeof icons) {
  if (!marker) {
    marker = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    marker.id = 'pen-endpoint-target';
    marker.setAttribute('aria-hidden', 'true');
    marker.setAttribute('pointer-events', 'none');
    marker.innerHTML = `
      <circle r="8" stroke="white" stroke-width="4" fill="white" fill-opacity=".8"/>
      <circle r="8" stroke="${SELECTION_COLOR}" stroke-width="2" fill="none"/>
      <circle r="2.5" fill="${SELECTION_COLOR}"/>
      <circle cx="14" cy="-14" r="10" fill="${cssVariable('chrome')}" stroke="white" stroke-width="1.5"/>
      <path transform="translate(14 -14)" fill="none" stroke="white" stroke-width="1.8" stroke-linecap="round"/>
    `;
    document.getElementById('selectorParentGroup')?.append(marker);
  }

  marker.setAttribute('transform', `translate(${point.x * zoom} ${point.y * zoom})`);
  marker.lastElementChild!.setAttribute('d', icons[action]);
  marker.style.display = '';
}

export function resetPenTargets() {
  cache?.observer.disconnect();
  cache = null;
  marker?.remove();
  marker = null;
}

export function findPenTarget(
  x: number,
  y: number,
  zoom: number,
  draft: ISVGPathElement | null,
  origin: null | PenEndpoint,
) {
  const layer = layerManager.getCurrentLayerElement();

  if (!layer) {
    resetPenTargets();

    return null;
  }

  // Undo, layer edits and same-ID replacements may happen while the Pen
  // stays active. Include synchronous changes before the next pointer hit.
  if (cache?.layer !== layer || cache.observer.takeRecords().some(({ target }) => target !== draft)) {
    cache?.observer.disconnect();

    const observer = new MutationObserver((changes) => {
      if (changes.some(({ target }) => target !== draft)) resetPenTargets();
    });

    observer.observe(layer, {
      attributeFilter: [
        'class',
        'clip-path',
        'd',
        'data-group-ids',
        'data-lock',
        'data-np',
        'data-text-guide',
        'data-vertex-corners',
        'display',
        'opacity',
        'style',
        'transform',
        'transform-origin',
        'visibility',
      ],
      childList: true,
      subtree: true,
    });

    const paths = Array.from(layer.children).filter((child): child is SVGPathElement => child.localName === 'path');

    cache = { ends: paths.flatMap(endpointsOf), layer, observer };
  }

  let distanceSquared = ((navigator.maxTouchPoints > 0 ? 12 : 8) / zoom) ** 2;
  let hit: null | PenEndpoint = null;

  for (const end of cache.ends) {
    if (end.element === draft || (end.element === origin?.element && end.index === origin.index)) continue;

    const delta = (x - end.x) ** 2 + (y - end.y) ** 2;

    if (delta <= distanceSquared) {
      distanceSquared = delta;
      hit = end;
    }
  }

  if (hit) {
    const closes = hit.element === origin?.element && hit.contour === origin.contour;

    showMarker(hit, zoom, closes ? 'close' : draft?.pathSegList.numberOfItems ? 'join' : 'extend');
  } else if (!origin && draft && draft.pathSegList.numberOfItems > 1) {
    const start = draft.pathSegList.getItem(0);

    if (Math.max(Math.abs(x - start.x), Math.abs(y - start.y)) <= 6 / zoom) showMarker(start, zoom, 'close');
    else if (marker) marker.style.display = 'none';
  } else if (marker) {
    marker.style.display = 'none';
  }

  return hit;
}

// An edge stores its destination and incoming handles. Reversing moves the edge to the
// previous anchor, while node types and corner treatments stay on their original anchor.
function reverse(points: Vertex[]): Vertex[] {
  return points.map((_, i) => {
    const j = points.length - 1 - i;
    const { corner, nodeType, x, y } = points[j];
    const anchor = { corner, nodeType, x, y };
    const edge = points[j + 1];

    if (!edge) return { ...anchor, relative: false, type: SVG.MOVE_TO } as Vertex;

    const next = { ...edge, ...anchor };

    if (next.type === SVG.CURVE_TO) {
      [next.x1, next.x2] = [next.x2, next.x1];
      [next.y1, next.y2] = [next.y2, next.y1];
    } else if (next.type === SVG.ARC) {
      next.sweepFlag = next.sweepFlag ? 0 : 1;
    } else if (next.type === SVG.QUAD_TO) {
      next.quadSide = next.quadSide ? 0 : 1;
    }

    return next;
  });
}

function writeContours(element: SVGPathElement, contours: Contour[]) {
  const commands: Command[] = [];
  const corners: CornerModel['corners'] = {};
  const nodes: Record<number, number> = {};
  const controls: Record<number, number> = {};
  let index = 0;

  for (const { closed, points } of contours) {
    for (const point of points) {
      if (point.nodeType !== undefined) nodes[index] = point.nodeType;

      if (point.corner) corners[index] = point.corner;

      if (point.quadSide) controls[commands.length] = point.quadSide;

      commands.push(point);
      index++;
    }

    if (closed) {
      commands.push({ type: SVG.CLOSE_PATH });
      index--;
    }
  }

  writeCorners(element, { corners, source: SVG.encode(commands), version: 1 });

  for (const [attr, info] of Object.entries({ 'data-nodeTypes': nodes, 'data-segInfo': controls })) {
    if (Object.keys(info).length) element.setAttribute(attr, JSON.stringify(info));
    else element.removeAttribute(attr);
  }
}

export function commitPenExtension(
  draft: SVGPathElement,
  origin: null | PenEndpoint,
  target: null | PenEndpoint,
  firstHandle: null | Point,
) {
  // Drawing into an existing end from blank space is a continuation in reverse.
  const start = origin ?? target!;
  const end = origin ? target : null;
  const { element } = start;

  if (!editable(element) || (end && !editable(end.element))) return null;

  const model = shapeModel(element);
  const placement: { local?: DOMMatrix } = {};
  const matrix = matrixFor(element, placement);

  if (matrix === undefined) return null;

  const inverse = matrix?.inverse();

  if (!model || (inverse && !Number.isFinite(inverse.a))) return null;

  const contours = readContours(element, model);
  const active = contours[start.contour];

  if (!active || active.closed || active.points.length < 2) return null;

  const d = draft.getAttribute('d')!;
  const bridge = SVG.parse(inverse ? transformSource(d, inverse) : d) as Vertex[];
  const points = start.head ? reverse(active.points) : [...active.points];

  // Match the Pen's live preview. A plain click after resuming is straight, dragging a
  // new anchor reflects its incoming handle to form the next Bézier control point.
  const connect = (output: Vertex[], next: Vertex) => {
    const last = bridge.at(-1)!;
    const { x, y } = next;

    if (Math.hypot(last.x - x, last.y - y) <= 1e-7) return;

    const control =
      last.type === SVG.CURVE_TO
        ? { x: 2 * last.x - last.x2, y: 2 * last.y - last.y2 }
        : bridge.length === 1 && firstHandle && (inverse?.transformPoint(firstHandle) ?? firstHandle);

    output.push(
      control
        ? { relative: false, type: SVG.CURVE_TO, x, x1: control.x, x2: x, y, y1: control.y, y2: y }
        : { relative: false, type: SVG.LINE_TO, x, y },
    );
  };

  if (!origin) connect(bridge, points.at(-1)!);

  for (const point of (origin ? bridge : reverse(bridge)).slice(1)) points.push(point);

  const other = end && end.element !== element ? end.element : null;

  if (end) {
    let targets = contours;

    if (other) {
      const otherModel = shapeModel(other);
      const transform = matrixFor(other);

      if (!otherModel || transform === undefined) return null;

      targets = readContours(
        other,
        otherModel,
        inverse && transform ? inverse.multiply(transform) : (inverse ?? transform),
      );
    }

    const destination = targets[end.contour];

    if (!destination || destination.closed || destination.points.length < 2) return null;

    const tail = end.head ? destination.points : reverse(destination.points);

    connect(points, tail[0]);

    if (destination === active) {
      active.closed = true;
    } else {
      for (let i = 1; i < tail.length; i++) points.push(tail[i]);

      targets.splice(end.contour, 1);

      if (other) contours.push(...targets);
    }
  }

  active.points = start.head ? reverse(points) : points;

  const attrs = Object.fromEntries(
    ['d', cornerAttribute, 'data-nodeTypes', 'data-segInfo'].map((name) => [name, element.getAttribute(name)]),
  );

  // A percentage pivot relative to the fill/stroke box would move as soon
  // as d changes. Freeze the measured local transform before extending it.
  if (placement.local && ['fill-box', 'stroke-box'].includes(element.style.transformBox)) {
    const frame = placementAttributes(element, '', placement.local);

    for (const [name, value] of Object.entries(frame)) {
      attrs[name] = element.getAttribute(name);

      if (value === null) element.removeAttribute(name);
      else element.setAttribute(name, value.trim());
    }
  }

  if (element.style.getPropertyValue('d')) {
    if (!('style' in attrs)) attrs.style = element.getAttribute('style');

    element.style.removeProperty('d');
  }

  writeContours(element, contours);

  const change = new history.ChangeElementCommand(element, { ...attrs }, 'Extend path');

  // Leaving node editing writes control metadata even when none existed on the original.
  // Include these values in replay and pin a pure rotation to its original pivot.
  for (const name of ['data-nodeTypes', 'data-segInfo']) {
    change.oldValues[name] = attrs[name];
    change.newValues[name] = element.getAttribute(name);
  }

  if (element.hasAttribute('transform') && !('transform' in attrs)) {
    change.oldValues.transform = element.getAttribute('transform');
    change.newValues.transform = change.oldValues.transform;
  }

  if (!other) return { command: change, element };

  const batch = new history.BatchCommand('Join paths');

  batch.addSubCommand(change);
  batch.addSubCommand(new history.RemoveElementCommand(other, other.nextSibling, other.parentNode!));
  other.remove();

  return { command: batch, element };
}
