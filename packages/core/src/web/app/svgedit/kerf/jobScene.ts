import paper from 'paper';

import { promarkModels } from '@core/app/actions/beambox/constant';
import { laserModules, LayerModule, type LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import NS from '@core/app/constants/namespaces';
import { href, isBitmap } from '@core/app/svgedit/bitmapInstances/model';
import { pruneToCanvas } from '@core/app/svgedit/canvases/scope';
import { elementMatrix, readPaths, shapePath } from '@core/app/svgedit/dashes/geometry';
import { copySymbol } from '@core/app/svgedit/dashes/jobScene';
import { dashShapes } from '@core/app/svgedit/dashes/pattern';
import { cornerAttribute } from '@core/app/svgedit/vertexCorners/model';
import { hasBoxKitKerf } from '@core/helpers/boxgen/boxKitData';

import { KerfError } from './error';
import { offsetContours } from './geometry';

const compensated = new WeakSet<Element>();

export const isKerfJobPath = (element: Element) => compensated.has(element);

const shapeAttrs = new Set([
  cornerAttribute,
  'cx',
  'cy',
  'd',
  'height',
  'pathLength',
  'points',
  'r',
  'rx',
  'ry',
  'width',
  'x',
  'y',
]);
const useAttrs = new Set(['x', 'y', 'width', 'height', 'href']);

function asElement(source: Element, tag: string, omit?: Set<string>): Element {
  const target = source.ownerDocument.createElementNS(NS.SVG, tag);

  for (const attr of Array.from(source.attributes)) {
    if (!omit?.has(attr.localName)) target.setAttributeNS(attr.namespaceURI, attr.name, attr.value);
  }

  return target;
}

function hidden(element: Element) {
  const style = (element as SVGElement).style;

  return (
    element.matches('[display="none"],[visibility="hidden"],[opacity="0"]') ||
    style?.display === 'none' ||
    style?.visibility === 'hidden' ||
    style?.opacity === '0'
  );
}

function enabled(layer: Element) {
  const moduleId = Number(layer.getAttribute('data-module') ?? LayerModule.LASER_UNIVERSAL) as LayerModuleType;

  return (
    layer.matches('g.layer[data-kerf]') &&
    Number(layer.getAttribute('data-kerf')) !== 0 &&
    laserModules.has(moduleId) &&
    !hidden(layer) &&
    !layer.matches('[data-ref="1"],[data-ref="true"],[data-repeat="0"],[data-fullcolor="1"]')
  );
}

export function hasKerfLayers(root: Element, workarea = root.getAttribute('data-workarea')) {
  return (
    !promarkModels.has(workarea ?? '') &&
    workarea !== 'fuv1' &&
    root.getAttribute('data-inner-engraving') !== 'true' &&
    Array.from(root.children).some(enabled)
  );
}

interface Paint {
  fill: string;
  fillOpacity: string;
  stroke: string;
  unsupported: boolean;
  wire: boolean;
}

function paintFor(el: Element, parent: Paint): Paint {
  const style = (el as SVGElement).style;
  const filter = style?.filter || el.getAttribute('filter');

  return {
    fill: style?.fill || el.getAttribute('fill') || parent.fill,
    fillOpacity: style?.fillOpacity || el.getAttribute('fill-opacity') || parent.fillOpacity,
    stroke: style?.stroke || el.getAttribute('stroke') || parent.stroke,
    unsupported:
      parent.unsupported ||
      Boolean(style?.transform || style?.clipPath || style?.mask) ||
      Boolean(filter && filter !== 'none' && !filter.startsWith('url(#filter#')) ||
      el.matches('[clip-path]:not([clip-path="none"]):not([clip-path="url(#scene_mask)"]),[mask]:not([mask="none"])'),
    wire: parent.wire || el.getAttribute('data-wireframe') === 'true',
  };
}

// Never edit a definition that may also be used on another layer. Resolve each placement
// separately, retaining its transform, paint and local references in the detached job.
function compensateLayer(
  layer: Element,
  definitions: Map<string, Element>,
  minY: number,
  inspect?: (index: number, points: paper.Point[]) => void,
) {
  if (hasBoxKitKerf(layer)) throw new KerfError('kerf_already_applied');

  const bedPaths: paper.Path[] = [];
  const owners: number[] = [];
  let owner = -1;
  const writers: Array<(result: paper.Point[][]) => void> = [];
  let budget = 30_000;
  let bytes = 8 * 1024 * 1024;
  let serial = 0;

  function visit(el: Element, parent: paper.Matrix, inherited: Paint, depth = 0) {
    if (--budget < 0 || depth > 60) throw new KerfError('kerf_unsupported');

    if (
      hidden(el) ||
      isBitmap(el) ||
      el.matches(
        'defs,title,desc,metadata,filter,style,clipPath,mask,pattern,text,line,[data-bitmap-instance],[data-stl],[data-fullcolor="1"]',
      )
    ) {
      return;
    }

    const paint = paintFor(el, inherited);
    const matrix = elementMatrix(el, parent);

    if (el.localName === 'use') {
      const link = href(el);
      const original = link.startsWith('#') ? definitions.get(link.slice(1)) : undefined;
      const origin = original?.getAttribute('data-origin-symbol');
      const ref = origin ? definitions.get(origin) : original;
      const x = Number(el.getAttribute('x'));
      const y = Number(el.getAttribute('y'));

      if (!ref || ref.hasAttribute('viewBox') || !Number.isFinite(x + y)) throw new KerfError('kerf_unsupported');

      const group = asElement(el, 'g', useAttrs);
      const ids = [ref, ...ref.querySelectorAll('[id]')].map((node) => node.id).filter(Boolean);
      let suffix: string;

      do {
        suffix = '-kerf-' + ++serial;
      } while (ids.some((id) => definitions.has(id + suffix)));

      const clone = copySymbol(ref, suffix);
      const content = clone.localName === 'symbol' ? asElement(clone, 'g') : clone;

      if (content !== clone) content.append(...Array.from(clone.childNodes));

      for (const child of [content, ...content.querySelectorAll('[id]')]) {
        if (child.id) definitions.set(child.id, child);
      }

      group.setAttribute('transform', (el.getAttribute('transform') || '') + ' translate(' + x + ' ' + y + ')');
      group.append(content);

      const before = bedPaths.length;

      visit(content, matrix.translate(new paper.Point(x, y)), paint, depth + 1);

      if (bedPaths.length > before) el.replaceWith(group);

      return;
    }

    if (el.localName === 'g') {
      for (const child of Array.from(el.children)) {
        if (depth === 0) owner += 1;

        visit(child, matrix, paint, depth + 1);
      }

      return;
    }

    if (
      !paint.wire &&
      (paint.stroke === 'none' ||
        (!['#fff', '#ffffff', 'none'].includes(paint.fill.toLowerCase()) && Number(paint.fillOpacity) !== 0))
    ) {
      return;
    }

    if (!el.matches(dashShapes)) throw new KerfError('kerf_unsupported');

    const d = shapePath(el);

    bytes -= d.length;

    if (bytes < 0 || /NaN|Infinity/.test(d)) throw new KerfError('kerf_unsupported');

    const paths = readPaths(d).children as paper.Path[];

    if (!paths.some((path) => path.closed)) return;

    if (paint.unsupported || !matrix.isInvertible()) throw new KerfError('kerf_unsupported');

    const inverse = matrix.inverted();
    const parts = paths.map((path) => {
      if (!path.closed) return path.pathData;

      path.transform(matrix);

      if (inspect) owners.push(owner);

      return bedPaths.push(path) - 1;
    });

    writers.push((result) => {
      const output = asElement(el, 'path', shapeAttrs);
      const data = parts.map((part) => {
        if (typeof part === 'string') return part;

        const points = result[part].map((point) => {
          const { x, y } = inverse.transform(point);

          if (!Number.isFinite(x + y)) throw new KerfError();

          return x + ' ' + y;
        });

        return 'M' + points.join('L') + 'Z';
      });

      output.setAttribute('d', data.join(''));
      compensated.add(output);
      el.replaceWith(output);
    });
  }

  visit(layer, new paper.Matrix(), { fill: 'none', fillOpacity: '1', stroke: '', unsupported: false, wire: false });

  const result = offsetContours(bedPaths, Number(layer.getAttribute('data-kerf')));

  if (inspect) {
    result.forEach((points, index) => inspect(owners[index], points));

    return;
  }

  // Preserve the extents of untouched raster and open paths. The exporter's Y origin
  // is shifted for expanded work areas (see annotateLayerBBox).
  const bbox = layer.getAttribute('data-bbox')?.split(',').map(Number);

  if (bbox?.length === 4 && bbox.every(Number.isFinite) && result.length) {
    const [x0, y0, width, height] = bbox;
    let left = x0;
    let top = y0;
    let right = x0 + width;
    let bottom = y0 + height;

    for (const points of result) {
      for (const { x, y } of points) {
        left = Math.min(left, x);
        top = Math.min(top, y - minY);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y - minY);
      }
    }
    layer.setAttribute('data-bbox', [left, top, right - left, bottom - top].join(','));
  }

  for (const write of writers) write(result);
  layer.removeAttribute('data-kerf');
}

/** Inspect the same layer-wide offsets as export, before inverse transforms or dash expansion. */
export function kerfObjectsOutside(
  layer: Element,
  workarea: string,
  outside: (point: paper.Point) => boolean,
): Set<Element> {
  const objects = new Set<Element>();

  if (!enabled(layer) || !layer.parentElement || !hasKerfLayers(layer.parentElement, workarea)) return objects;

  const definitions = new Map(Array.from(layer.parentElement.querySelectorAll('[id]'), (el) => [el.id, el]));
  const originals = Array.from(layer.children);

  try {
    compensateLayer(layer.cloneNode(true) as Element, definitions, 0, (index, points) => {
      if (points.some(outside)) objects.add(originals[index]);
    });
  } catch {
    // Invalid offsets are reported by job preparation. Keep nominal warnings available here.
    objects.clear();
  }

  return objects;
}

/** No job-only data or curve approximations are ever written to the editable SVG. */
export function kerfJobScene(
  source: Element,
  canvasId?: string,
  workarea?: string,
  minY = 0,
  reuseDetached = false,
): Element {
  if (!hasKerfLayers(source, workarea)) return source;

  const root = reuseDetached && !source.isConnected ? source : (source.cloneNode(true) as Element);

  if (canvasId !== undefined) pruneToCanvas(root, canvasId);

  const definitions = new Map(Array.from(root.querySelectorAll('[id]'), (el) => [el.id, el]));

  try {
    for (const layer of Array.from(root.children).filter(enabled)) compensateLayer(layer, definitions, minY);
  } catch (error) {
    if (error instanceof KerfError) throw error;

    throw new KerfError();
  }

  return root;
}
