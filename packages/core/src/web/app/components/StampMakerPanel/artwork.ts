import NS from '@core/app/constants/namespaces';
import { href, isBitmap, originalUrl, setHref } from '@core/app/svgedit/bitmapInstances/model';
import { expandBitmapUses } from '@core/app/svgedit/bitmapInstances/scene';
import { dashShapes } from '@core/app/svgedit/dashes/pattern';
import undoManager from '@core/app/svgedit/history/undoManager';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import { getUseBBoxByDataXform } from '@core/app/svgedit/utils/getBBox';
import { resolveLocalHref } from '@core/app/svgedit/utils/href';
import { embedImageBlobs } from '@core/helpers/image/embedImageBlobs';
import { buildWebFontFaceCss } from '@core/helpers/image/webFontFaceCss';
import { getLayerDpmm } from '@core/helpers/layer/layer-config-helper';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';

import { fitRaster, type Size } from './raster';
import { stampMembers } from './selection';

export interface StampSelection {
  element: SVGGraphicsElement;
  matrix: DOMMatrix;
  mm?: Size;
  original: string;
  revision: number;
}

// Imported symbols, text guides and clip paths can live outside the selected group.
// Follow only local references, once per ID, without copying the rest of the drawing.
function includeReferences(svg: SVGSVGElement) {
  const defs = document.createElementNS(NS.SVG, 'defs');
  const nodes = [...svg.querySelectorAll('*')];

  svg.prepend(defs);

  const include = (target: Element | null) => {
    if (!target?.id || svg.getElementById(target.id)) return;

    const copy = target.cloneNode(true) as SVGElement;

    defs.append(copy);
    nodes.push(copy);
    for (const child of copy.querySelectorAll('*')) nodes.push(child);
  };

  for (const node of nodes) {
    // A paint server may define only a transform and inherit its stops
    // or tiles from a second local definition.
    if (node.matches('linearGradient, radialGradient, pattern')) include(resolveLocalHref(node));

    if (node.matches('use, textPath')) {
      const target = resolveLocalHref(node);
      const original = target?.getAttribute('data-origin-symbol');
      const vector = original && document.getElementById(original);

      // An imported SVG may display a zoom-dependent bitmap proxy. Render the
      // linked vector at stamp resolution without switching the live symbol.
      if (vector && vector.localName === 'symbol' && vector.getAttribute('data-image-symbol') === target?.id) {
        setHref(node, '#' + original);
        include(vector);
      } else {
        include(target);
      }
    }

    for (const key of ['clip-path', 'mask', 'fill', 'stroke', 'style']) {
      const value = node.getAttribute(key);

      if (!value?.includes('url(')) continue;

      for (const match of value.matchAll(/url\(["']?#([^"')]+)["']?\)/g)) include(document.getElementById(match[1]));
    }
  }
}

async function detachedSvg(element: SVGGraphicsElement) {
  const svg = document.createElementNS(NS.SVG, 'svg');
  const copy = element.cloneNode(true) as SVGGraphicsElement;

  // Keep the outer transform on the finished image, including rotation about an off-centre pivot.
  copy.removeAttribute('transform');
  copy.querySelectorAll('[data-imageborder]').forEach((border) => border.remove());
  svg.append(copy);
  expandBitmapUses(svg);
  includeReferences(svg);

  const images = [...svg.querySelectorAll('image')];

  for (const photo of images) {
    if (!/^(blob:|data:image\/)/.test(href(photo))) throw new Error('Missing local stamp bitmap');

    photo.removeAttribute('origImage');
    photo.removeAttribute('filter');
  }

  await embedImageBlobs(images);

  const fonts = await buildWebFontFaceCss([svg]);

  if (fonts) svg.insertAdjacentHTML('afterbegin', fonts);

  // Laser layer colours describe the operation. Keep actual grayscale pixels in photos.
  for (const shape of svg.querySelectorAll<SVGElement>(`${dashShapes},text,tspan,textPath,g,use`)) {
    if (shape.closest('clipPath, mask')) continue;

    for (const key of ['fill', 'stroke'] as const) {
      const paint = shape.style[key] || shape.getAttribute(key);

      if (paint && !['none', 'transparent'].includes(paint) && !paint.startsWith('url(')) shape.style[key] = 'black';
    }

    if (shape.matches(dashShapes) && shape.getAttribute('fill') === 'none' && shape.getAttribute('stroke') !== 'none') {
      shape.style.strokeWidth = '1.5';
    }
  }

  return svg;
}

export async function prepareStamp(element: SVGGraphicsElement) {
  const selection: StampSelection = {
    element,
    matrix: matrixToCanvas(element),
    original: originalUrl(element),
    revision: undoManager.getRevision(),
  };

  if (isBitmap(element)) return { image: element as SVGImageElement, selection, src: selection.original };

  if (element.matches('text') || element.querySelector('text')) await document.fonts.ready;

  const svg = await detachedSvg(element);
  const box = element.localName === 'use' ? getUseBBoxByDataXform(element as SVGUseElement) : element.getBBox();
  const { a, b, c, d } = selection.matrix;
  const sx = Math.hypot(a, b);
  const sy = Math.hypot(c, d);
  const layer = getObjectLayer(stampMembers(element)[0])!.elem;
  const dpmm = Math.max(20, getLayerDpmm(layer));
  // Keep a paper sample beyond edge-to-edge fills and the centreline of open strokes.
  const frame = element.localName !== 'text' || element.getAttribute('fill') === 'none';
  const mx = frame ? Math.max(1, 10 / (sx * dpmm)) : 0;
  const my = frame ? Math.max(1, 10 / (sy * dpmm)) : 0;
  const bounds = { height: box.height + 2 * my, width: box.width + 2 * mx, x: box.x - mx, y: box.y - my };
  const mm = { height: (bounds.height * sy) / 10, width: (bounds.width * sx) / 10 };
  const pixels = fitRaster({ height: Math.ceil(mm.height * dpmm), width: Math.ceil(mm.width * dpmm) });

  selection.mm = mm;
  svg.setAttribute('viewBox', `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`);
  svg.setAttribute('width', String(pixels.width));
  svg.setAttribute('height', String(pixels.height));
  svg.setAttribute('preserveAspectRatio', 'none');

  // Use the normal image decoder and worker. No temporary canvas object or history entry.
  const image = document.createElementNS(NS.SVG, 'image');

  for (const [key, value] of Object.entries(bounds)) image.setAttribute(key, String(value));

  const markup = new XMLSerializer().serializeToString(svg);
  const src = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' }));

  return { image, selection, src };
}
