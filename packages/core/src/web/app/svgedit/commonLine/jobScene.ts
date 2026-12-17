import paper from 'paper';

import { promarkModels } from '@core/app/actions/beambox/constant';
import NS from '@core/app/constants/namespaces';
import { href } from '@core/app/svgedit/bitmapInstances/model';
import { pruneToCanvas } from '@core/app/svgedit/canvases/scope';
import { elementMatrix, shapePath } from '@core/app/svgedit/dashes/geometry';
import { cornerAttribute } from '@core/app/svgedit/vertexCorners/model';

import { isCommonLineLayer } from './eligibility';
import { LineIndex, readEdges, trimmedPath } from './geometry';

const prepared = new WeakSet<Element>();
const geometry = new Set([
  'd',
  'height',
  'pathLength',
  'points',
  'rx',
  'ry',
  'width',
  'x',
  'x1',
  'x2',
  'y',
  'y1',
  'y2',
]);

export const isCommonLineJobPath = (node: Element) => prepared.has(node);

function replacement(node: Element, d: string): Element {
  const path = node.ownerDocument.createElementNS(NS.SVG, 'path');

  for (const attr of node.attributes) {
    if (!geometry.has(attr.localName)) path.setAttributeNS(attr.namespaceURI, attr.name, attr.value);
  }
  path.setAttribute('d', d);
  prepared.add(path);

  return path;
}

interface Paint {
  fill: string;
  stroke: string;
}

// Only editor-normalized, solid strokes participate. An excluded ancestor excludes
// all descendants, so an invisible or clipped object cannot erase a visible cut.
export function paintOf(node: Element, inherited: Paint): null | Paint {
  const style = (node as SVGElement).style;
  const filter = style?.filter || node.getAttribute('filter');
  const clip = style?.clipPath || node.getAttribute('clip-path');
  const dashed = style?.strokeDasharray || node.getAttribute('stroke-dasharray');
  const display = (style?.display || node.getAttribute('display'))?.trim().toLowerCase();
  const visibility = (style?.visibility || node.getAttribute('visibility') || '').trim().toLowerCase();

  if (
    node.matches('[data-bitmap-instance],[data-stl],[data-fullcolor="1"],[data-textpath-g],[data-np="1"],[mask]') ||
    node.hasAttribute(cornerAttribute) ||
    style?.transform ||
    style?.mask ||
    display === 'none' ||
    ['collapse', 'hidden'].includes(visibility) ||
    Number(style?.opacity || node.getAttribute('opacity') || 1) !== 1 ||
    Number(style?.strokeOpacity || node.getAttribute('stroke-opacity') || 1) !== 1 ||
    !(Number.parseFloat(style?.strokeWidth || node.getAttribute('stroke-width') || '1') > 0) ||
    (dashed && dashed !== 'none') ||
    (filter && filter !== 'none' && !filter.startsWith('url(#filter#')) ||
    (clip && clip !== 'none' && !(node.matches('g.layer') && clip === 'url(#scene_mask)'))
  ) {
    return null;
  }

  return {
    fill: style?.fill || node.getAttribute('fill') || inherited.fill,
    stroke: style?.stroke || node.getAttribute('stroke') || inherited.stroke,
  };
}

// Presentation attributes can retain unnormalized CSS functions and alpha.
// Only plain colours are evidence that another stroke is redundant.
function isSolidStroke(value: string): boolean {
  const stroke = value.trim();

  if (/^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(stroke)) return true;

  if (/^[a-z]+$/i.test(stroke)) {
    return !/^(?:none|transparent|inherit|currentcolor|initial|unset|revert)$/i.test(stroke);
  }

  return /^(?:rgb|hsl)\([\d.%+\s-]+(?:,[\d.%+\s-]+,[\d.%+\s-]+)?\)$/i.test(stroke);
}

function collectShapes(layer: Element, referenced: Set<string>, lines?: LineIndex) {
  const shapes = new Map<Element, ReturnType<typeof readEdges>>();
  let nodes = 30_000;
  let bytes = 8 * 1024 * 1024;
  let segments = 100_000;

  function visit(node: Element, parent: paper.Matrix, inherited: Paint, depth: number): boolean {
    if (--nodes < 0 || depth > 60) return false;

    if (
      !node.matches('g,rect,line,polygon,polyline,path') ||
      (node.id && referenced.has(node.id)) ||
      (node !== layer && node.matches('g.layer'))
    ) {
      return true;
    }

    const paint = paintOf(node, inherited);

    if (!paint) return true;

    if (node.hasAttribute('transform') && !(node as SVGGraphicsElement).transform?.baseVal.numberOfItems) return true;

    const matrix = elementMatrix(node, parent);

    if (!matrix.isInvertible()) return true;

    if (node.localName === 'g') {
      for (const child of node.children) {
        if (!visit(child, matrix, paint, depth + 1)) return false;
      }

      return true;
    }

    if (
      !isSolidStroke(paint.stroke) ||
      (node.localName !== 'line' &&
        paint.fill !== 'none' &&
        Number((node as SVGElement).style?.fillOpacity || node.getAttribute('fill-opacity') || 1) !== 0) ||
      Number(node.getAttribute('rx')) !== 0 ||
      Number(node.getAttribute('ry')) !== 0
    ) {
      return true;
    }

    const d = shapePath(node);

    bytes -= d.length;

    if (bytes < 0 || d.length > 512_000) return false;

    const edges = readEdges(d);

    segments -= edges.length;

    if (segments < 0) return false;

    if (edges.length) {
      lines?.add(edges, matrix);
      shapes.set(node, edges);
    }

    return true;
  }

  if (visit(layer, new paper.Matrix(), { fill: 'black', stroke: 'none' }, 0)) return shapes;

  return;
}

function mergeLayer(layer: Element, referenced: Set<string>) {
  const lines = new LineIndex();
  const shapes = collectShapes(layer, referenced, lines);

  if (!shapes) return;

  lines.trimOverlaps();

  for (const [node, edges] of shapes) {
    const d = trimmedPath(edges);

    if (d === null) continue;

    if (d) node.replaceWith(replacement(node, d));
    else node.remove();
  }
}

function supportsMerging(source: Element, workarea: null | string) {
  return (
    !promarkModels.has(workarea ?? '') && workarea !== 'fuv1' && source.getAttribute('data-inner-engraving') !== 'true'
  );
}

function referencedIds(root: Element) {
  const referenced = new Set<string>();

  for (const node of root.querySelectorAll('use,textPath')) {
    const link = href(node);

    if (link.startsWith('#')) referenced.add(link.slice(1));
  }

  return referenced;
}

// Smart Nest can prefer shared edges only for cuts the exporter will merge.
// Use the same layer walk and work limits, without indexing the old positions.
export function canMergeOutlines(source: Element, layer: Element, parts: SVGElement[], workarea: string) {
  if (!isCommonLineLayer(layer) || !supportsMerging(source, workarea)) return false;

  const shapes = collectShapes(layer, referencedIds(source));

  return parts.every((part) => {
    const edges = shapes?.get(part);

    if (!edges || edges.length < 3 || (shapePath(part).match(/m/gi) ?? []).length !== 1) return false;

    const first = edges[0].start;
    const last = edges[edges.length - 1].end;

    return first.x === last.x && first.y === last.y;
  });
}

export function commonLineJobScene(
  source: Element,
  canvasId?: string,
  workarea = source.getAttribute('data-workarea'),
) {
  if (!supportsMerging(source, workarea) || !Array.from(source.children).some(isCommonLineLayer)) return source;

  const root = source.cloneNode(true) as Element;

  if (canvasId !== undefined) pruneToCanvas(root, canvasId);

  const referenced = referencedIds(root);

  for (const layer of Array.from(root.children).filter(isCommonLineLayer)) {
    mergeLayer(layer, referenced);
    layer.removeAttribute('data-common-line');
  }

  return root;
}
