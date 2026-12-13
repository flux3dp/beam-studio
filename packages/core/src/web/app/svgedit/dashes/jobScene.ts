import paper from 'paper';

import NS from '@core/app/constants/namespaces';
import { pruneToCanvas } from '@core/app/svgedit/canvases/scope';
import { cornerAttribute } from '@core/app/svgedit/vertexCorners/model';
import i18n from '@core/helpers/i18n';

import { DashDensityError, elementMatrix, segmentPath, shapePath } from './geometry';
import { dashArray, dashedShapeSelector, dashOffset, hasDashedShapes, readPattern } from './pattern';

// Detached paths already contain calibrated cuts. Re-parsing them through the general SVG
// serializer rounds relative coordinates and can erase short cuts on scaled elements.
const segmentedPaths = new WeakSet<Element>();

export const isSegmentedJobPath = (elem: Element): boolean => segmentedPaths.has(elem);

const shapeAttributes = new Set([
  cornerAttribute,
  'cx',
  'cy',
  'd',
  'stroke-linecap',
  'height',
  'pathLength',
  'points',
  'r',
  'rx',
  'ry',
  'width',
  'x',
  'x1',
  'x2',
  'y',
  'y1',
  'y2',
  dashArray,
  dashOffset,
]);

function bedMatrix(elem: Element, root: Element, base: paper.Matrix): paper.Matrix {
  const ancestors: Element[] = [];

  for (let node: Element | null = elem; node && node !== root; node = node.parentElement) {
    ancestors.push(node);
  }

  return ancestors.reverse().reduce((matrix, node) => elementMatrix(node, matrix), base);
}

function expand(elem: Element, matrix: paper.Matrix) {
  const pattern = readPattern(elem);

  if (!pattern.length || elem.closest('[data-fullcolor="1"],[data-stl]')) return;

  // A filled path still supplies its interior, even in an older SVG with a dash presentation attribute.
  const fill = elem.getAttribute('fill')?.toLowerCase();

  if (
    elem.tagName !== 'line' &&
    fill &&
    !['#fff', '#ffffff', 'none'].includes(fill) &&
    Number(elem.getAttribute('fill-opacity') ?? 1) !== 0
  ) {
    return;
  }

  const path = elem.ownerDocument.createElementNS(NS.SVG, 'path');

  for (const attr of Array.from(elem.attributes)) {
    if (!shapeAttributes.has(attr.name)) path.setAttributeNS(attr.namespaceURI, attr.name, attr.value);
  }
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke-width', '1');
  try {
    path.setAttribute('d', segmentPath(shapePath(elem), pattern, Number(elem.getAttribute(dashOffset)), matrix));
  } catch (error) {
    if (error instanceof DashDensityError) {
      throw new TypeError(i18n.lang.beambox.right_panel.object_panel.option_panel.dash.dense);
    }

    throw error;
  }
  segmentedPaths.add(path);
  elem.replaceWith(path);
}

/** Preserve internal clips, gradients and scoped CSS when another instance needs different cut positions. */
export function copySymbol(source: Element, suffix: string): Element {
  const clone = source.cloneNode(true) as Element;
  const nodes = [clone, ...clone.querySelectorAll('*')];
  const ids = new Map(nodes.filter((node) => node.id).map((node) => [node.id, node.id + suffix]));
  const urlReferences = (value: string) =>
    value.replace(/url\(#([^)]+)\)/g, (token, id: string) => (ids.has(id) ? `url(#${ids.get(id)})` : token));
  // The editor generates plain SVG IDs. Match just the selector, leaving :not(...) and class selectors intact.
  const selectors = (css: string) =>
    css.replace(/([^{}]+)\{/g, (rule) =>
      rule.replace(/#([\w-]+)/g, (token, id: string) => (ids.has(id) ? '#' + ids.get(id) : token)),
    );

  for (const node of nodes) {
    if (node.id) node.id = ids.get(node.id)!;

    for (const attr of Array.from(node.attributes)) {
      if (attr.localName === 'href' && attr.value.startsWith('#') && ids.has(attr.value.slice(1))) {
        attr.value = '#' + ids.get(attr.value.slice(1));
      } else if (attr.value.includes('url(')) {
        attr.value = urlReferences(attr.value);
      }
    }

    if (node.localName === 'style') node.textContent = selectors(urlReferences(node.textContent || ''));
  }

  return clone;
}

function inactive(elem: Element) {
  for (let node: Element | null = elem; node; node = node.parentElement) {
    const style = (node as SVGElement).style;

    if (
      node.matches('[display="none"],[visibility="hidden"],[opacity="0"],[data-fullcolor="1"],[data-stl]') ||
      style?.display === 'none' ||
      style?.visibility === 'hidden' ||
      style?.opacity === '0' ||
      (node.matches('g.layer') && node.matches('[data-ref="1"],[data-ref="true"],[data-repeat="0"]'))
    ) {
      return true;
    }

    if (node.localName === 'symbol') break;
  }

  return false;
}

/** The no-dash fast path returns the very same root for the ordinary serializer. */
export function dashedJobScene(source: Element, canvasId?: string, reuseDetached = false): Element {
  if (!hasDashedShapes(source)) return source;

  const root = reuseDetached && !source.isConnected ? source : (source.cloneNode(true) as Element);

  if (canvasId !== undefined) pruneToCanvas(root, canvasId);

  const identity = new paper.Matrix();
  const leaves = Array.from(root.querySelectorAll(dashedShapeSelector));
  const definitions = new Set<Element>();

  for (const elem of leaves) {
    const symbol = elem.closest('symbol');

    if (symbol) {
      definitions.add(symbol);
    } else if (!elem.closest('defs,clipPath,mask,pattern,marker') && !inactive(elem)) {
      expand(elem, bedMatrix(elem, root, identity));
    }
  }

  // Follow only references reachable from output artwork, including nested symbols.
  const symbolsById = new Map(Array.from(root.querySelectorAll('symbol[id]'), (symbol) => [symbol.id, symbol]));
  const usesBySymbol = new Map<Element, Element[]>();
  const queue = Array.from(root.querySelectorAll('use')).filter(
    (use) => !use.closest('defs,symbol,clipPath,mask,pattern,marker'),
  );

  for (const use of queue) {
    if (inactive(use)) continue;

    const link = use.getAttributeNS(NS.XLINK, 'href') || use.getAttribute('href');
    const symbol = link?.startsWith('#') && symbolsById.get(link.slice(1));

    if (!symbol) continue;

    if (!usesBySymbol.has(symbol)) {
      usesBySymbol.set(symbol, []);
      queue.push(...Array.from(symbol.querySelectorAll('use')).filter((child) => child.closest('symbol') === symbol));
    }

    usesBySymbol.get(symbol)!.push(use);
  }

  let copy = 0;
  const existingIds = new Set(Array.from(root.querySelectorAll('[id]'), (node) => node.id));

  for (const symbol of definitions) {
    const instances = usesBySymbol.get(symbol) ?? [];
    // The first instance can keep the original symbol id. Make all copies before changing its geometry.
    const localIds = [symbol.id, ...Array.from(symbol.querySelectorAll('[id]'), (node) => node.id)];
    const symbols = instances.map((use, index) => {
      if (index === 0) return symbol;

      let suffix: string;

      do {
        suffix = `-dash-${++copy}`;
      } while (localIds.some((id) => existingIds.has(id + suffix)));
      localIds.forEach((id) => existingIds.add(id + suffix));

      const clone = copySymbol(symbol, suffix);

      symbol.after(clone);

      if (use.hasAttributeNS(NS.XLINK, 'href')) use.setAttributeNS(NS.XLINK, 'xlink:href', '#' + clone.id);
      else use.setAttribute('href', '#' + clone.id);

      return clone;
    });

    instances.forEach((use, index) => {
      const instance = symbols[index];
      const matrix = bedMatrix(use, root, identity);

      for (const elem of instance.querySelectorAll(dashedShapeSelector)) {
        if (!elem.closest('clipPath,mask,pattern,marker') && !inactive(elem)) {
          expand(elem, bedMatrix(elem, instance, matrix));
        }
      }
    });
  }

  return root;
}

/** Generated task scenes (e.g. Print and Cut calibration) bypass the editor serializer. */
export function expandGeneratedScene(svg: string): string {
  if (!svg.includes(dashArray)) return svg;

  const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  const job = dashedJobScene(root);

  return job === root ? svg : new XMLSerializer().serializeToString(job);
}
