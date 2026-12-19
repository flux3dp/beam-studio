import { shapePath } from '@core/app/svgedit/dashes/geometry';
import { dashShapes } from '@core/app/svgedit/dashes/pattern';
import getRealSymbol from '@core/helpers/symbol-helper/getRealSymbol';

import type { Outline } from './ObjectPreview/types';

// Avoid getCTM on the hidden canvases. Read each SVG transform without consolidating the live list.
export function transform(node: Element, parent: DOMMatrix) {
  let result = parent;
  const list = (node as SVGGraphicsElement).transform?.baseVal;

  for (let i = 0; list && i < list.numberOfItems; i++) result = result.multiply(list.getItem(i).matrix);

  return result;
}

// The mapping belongs to the viewport, not each outline. A <use> can
// override its target viewport size, but the viewBox must apply only once.
function viewport(node: Element, base: DOMMatrix, instance?: Element) {
  const offset = base.translate(
    Number.parseFloat(node.getAttribute('x') || '0'),
    Number.parseFloat(node.getAttribute('y') || '0'),
  );
  const view = (node as SVGSVGElement | SVGSymbolElement).viewBox?.baseVal;

  if (!view?.width || !view.height) return offset;

  const { height, width, x: left, y: top } = view;
  const w = Number.parseFloat(instance?.getAttribute('width') || node.getAttribute('width') || '0');
  const h = Number.parseFloat(instance?.getAttribute('height') || node.getAttribute('height') || '0');

  if (!(w > 0 && h > 0)) return offset;

  const ratio = node.getAttribute('preserveAspectRatio')?.trim() || 'xMidYMid meet';

  if (ratio.startsWith('none')) {
    offset.scaleSelf(w / width, h / height);
  } else {
    const k = ratio.includes('slice') ? Math.max(w / width, h / height) : Math.min(w / width, h / height);
    const x = ratio.includes('xMin') ? 0 : ratio.includes('xMax') ? 1 : 0.5;
    const y = ratio.includes('YMin') ? 0 : ratio.includes('YMax') ? 1 : 0.5;

    offset.translateSelf(x * (w - width * k), y * (h - height * k)).scaleSelf(k);
  }

  return offset.translateSelf(-left, -top);
}

export function hidden(node: Element) {
  const style = (node as SVGElement).style;
  const opacity = style?.opacity || node.getAttribute('opacity');

  return (
    node.matches('[display="none"],[visibility="hidden"],[data-stl],[data-bitmap-instance]') ||
    style?.display === 'none' ||
    style?.visibility === 'hidden' ||
    (!!opacity && Number.parseFloat(opacity) <= 0)
  );
}

interface Paint {
  dashed?: boolean;
  fill?: string;
  stroke?: string;
  wire?: boolean;
}

export interface SurfaceMark {
  fill?: string;
  matrix: DOMMatrix;
  node: Element;
  stroke?: string;
}

interface Result {
  marks?: SurfaceMark[];
  outlines: Outline[];
}

// A hole can end on its first point without an explicit Z. Only the mesh worker
// decides which contours close. This prevents engraving the same ring again.
function returnsToStart(node: Element) {
  if (typeof SVGGeometryElement === 'undefined' || !(node instanceof SVGGeometryElement)) return false;

  try {
    const first = node.getPointAtLength(0);
    const last = node.getPointAtLength(node.getTotalLength());

    return first.x === last.x && first.y === last.y;
  } catch {
    return false;
  }
}

// The snapshot and Assembly Lab each share one traversal budget across all placements.
export function createOutlineReader(signal: AbortSignal) {
  let start = performance.now();
  let budget = 45000;
  let bytes = 0;
  const pause = async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));

    if (signal.aborted) throw signal.reason ?? new DOMException('Preview cancelled', 'AbortError');

    start = performance.now();
  };

  // The instance CTM already contains its own transform, but excludes x and y.
  async function readUse(node: Element, target: Element, matrix: DOMMatrix, paint: Paint, result: Result, level = 0) {
    if (hidden(node) || node.matches('[clip-path],[mask]')) return;

    const offset = matrix.translate(
      Number.parseFloat(node.getAttribute('x') || '0'),
      Number.parseFloat(node.getAttribute('y') || '0'),
    );

    await read(target, offset, paint, result, level + 1, node);
  }

  async function read(node: Element, base: DOMMatrix, paint: Paint, result: Result, level = 0, instance?: Element) {
    if (--budget < 0 || level > 64) throw new RangeError('Excessive SVG tree');

    if (performance.now() - start >= 6) await pause();

    if (hidden(node) || node.matches('defs,mask,clipPath,pattern,marker,title,desc,filter')) return;

    const style = (node as SVGElement).style;
    const fill = style?.fill || node.getAttribute('fill') || paint.fill;
    const stroke = style?.stroke || node.getAttribute('stroke') || paint.stroke;
    const pattern = style?.strokeDasharray || node.getAttribute('stroke-dasharray');
    const dashed = pattern ? pattern !== 'none' : paint.dashed;
    const wire = paint.wire || node.getAttribute('data-wireframe') === 'true';
    const matrix = transform(node, base);

    const surface = () => {
      result.marks?.push({ fill, matrix, node, stroke });
    };

    if (node.matches('text,image,[clip-path],[mask]')) return surface();

    if (node.localName === 'use') {
      const target = getRealSymbol(node);

      if (target) await readUse(node, target, matrix, { dashed, fill, stroke, wire }, result, level);

      return;
    }

    if (node.matches('g,svg,symbol,a')) {
      const local = node.localName === 'svg' || node.localName === 'symbol' ? viewport(node, matrix, instance) : matrix;

      for (const child of node.children) await read(child, local, { dashed, fill, stroke, wire }, result, level + 1);

      return;
    }

    if (!node.matches(dashShapes)) return;

    if (node.localName === 'line' || dashed) return surface();

    const computed = getComputedStyle(node);
    const solid = fill ?? computed.fill;
    const filled =
      solid !== 'none' && solid !== 'transparent' && computed.fillOpacity !== '0' && !/^rgba\(.+, 0\)$/.test(solid);

    const ink = stroke ?? computed.stroke;

    if (
      !wire &&
      (filled ||
        ink === 'none' ||
        ink === 'transparent' ||
        /^rgba\(.+, 0\)$/.test(ink) ||
        computed.strokeOpacity === '0')
    ) {
      return surface();
    }

    const { a, b, c, d, e, f } = matrix;
    const path = shapePath(node);

    bytes += path.length;

    if (bytes > 12000000 || path.length > 2000000) throw new RangeError('Excessive SVG paths');

    if (path) {
      result.outlines.push({ d: path, matrix: [a, b, c, d, e, f] });

      if (result.marks && !/[zZ]/.test(path) && !returnsToStart(node)) surface();
    }
  }

  async function readPlacement(item: Element, target: Element, matrix: DOMMatrix, style: CSSStyleDeclaration) {
    const marks: SurfaceMark[] = [];
    const outlines: Outline[] = [];
    const paint = {
      dashed: !!style.strokeDasharray && style.strokeDasharray !== 'none',
      fill: style.fill,
      stroke: style.stroke,
      wire: item.getAttribute('data-wireframe') === 'true',
    };

    await readUse(item, target, matrix, paint, { marks, outlines });

    return { marks, outlines };
  }

  return { read, readPlacement };
}
