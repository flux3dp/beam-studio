import { dpmm } from '@core/app/actions/beambox/constant';
import NS from '@core/app/constants/namespaces';
import history from '@core/app/svgedit/history/history';
import { getReferencedIds } from '@core/app/svgedit/symbolDef/utils/references';
import { renderedLocalMatrix } from '@core/app/svgedit/utils/renderedLocalMatrix';

import { getLayerDpmm } from '../layer/layer-config-helper';
import { getObjectLayer } from '../layer/layer-helper';

import { createAndFinalizeImage } from './createAndFinalizeImage';
import { getPngUrlFromSvg } from './getPngUrlFromSvg';
import type { BBox, ConvertSvgToImageParams, ConvertToImageResult } from './types';

function reference(element: SVGElement, value: string) {
  const id = /^url\(['"]?#([^'")]+)['"]?\)$/.exec(value)?.[1];

  return id ? (element.ownerDocument.getElementById(id) as unknown as SVGElement) : null;
}

function paintPadding(element: SVGGraphicsElement) {
  const style = getComputedStyle(element);

  if (style.display === 'none' || style.visibility === 'hidden') return 0;

  const width = Number.parseFloat(style.strokeWidth) || 0;
  let padding = 0;

  if (style.stroke !== 'none' && width > 0 && !element.matches('g,svg')) {
    const miter = style.strokeLinejoin === 'miter' && element.matches('path,polygon,polyline');

    padding =
      (width / 2) *
      (miter ? Math.max(1, Number(style.strokeMiterlimit)) : style.strokeLinecap === 'square' ? Math.SQRT2 : 1);
  }

  // A rotated marker can project in any direction about its reference point.
  for (const value of [style.markerStart, style.markerMid, style.markerEnd]) {
    if (!value || value === 'none') continue;

    const marker = reference(element, value) as null | SVGMarkerElement;

    if (marker?.localName !== 'marker') continue;

    const w = marker.markerWidth.baseVal.value;
    const h = marker.markerHeight.baseVal.value;
    const view = marker.viewBox.baseVal;
    const x = (marker.refX.baseVal.value - view.x) * (view.width ? w / view.width : 1);
    const y = (marker.refY.baseVal.value - view.y) * (view.height ? h / view.height : 1);
    const factor = marker.getAttribute('markerUnits') === 'userSpaceOnUse' ? 1 : width;

    padding = Math.max(
      padding,
      factor * Math.hypot(Math.max(Math.abs(x), Math.abs(w - x)), Math.max(Math.abs(y), Math.abs(h - y))),
    );
  }

  if (style.filter && style.filter !== 'none') {
    const filter = reference(element, style.filter) as null | SVGFilterElement;

    if (filter?.localName === 'filter') {
      const box = element.getBBox();
      const relative = filter.getAttribute('filterUnits') !== 'userSpaceOnUse';
      const length = (v: SVGLength, size: number) =>
        relative ? (size * v.valueInSpecifiedUnits) / (v.unitType === 2 ? 100 : 1) : v.value;
      const left = length(filter.x.baseVal, box.width) - (relative ? 0 : box.x);
      const top = length(filter.y.baseVal, box.height) - (relative ? 0 : box.y);

      padding = Math.max(
        padding,
        -left,
        -top,
        left + length(filter.width.baseVal, box.width) - box.width,
        top + length(filter.height.baseVal, box.height) - box.height,
      );
    }
  }

  return padding;
}

// getBBox excludes paint. Read the selected subtree once at conversion time,
// mapping stroke, marker and filter extents into the output coordinate frame.
function rasterBounds(source: SVGGraphicsElement): BBox {
  const box = source.getBBox();
  const { a, b, c, d, e, f } = renderedLocalMatrix(source);
  const padding = paintPadding(source);
  let dx = padding * Math.max(1, Math.hypot(a, c));
  let dy = padding * Math.max(1, Math.hypot(b, d));

  if (source.localName === 'g') {
    let inverse: DOMMatrix | undefined;

    for (const child of source.querySelectorAll<SVGGraphicsElement>(
      'g,path,rect,ellipse,circle,line,polygon,polyline,image,svg',
    )) {
      if (child.closest('defs,marker,mask,clipPath,pattern,symbol')) continue;

      const extent = paintPadding(child);

      if (!extent) continue;

      inverse ??= (source.parentNode as SVGGraphicsElement).getScreenCTM()?.inverse();

      const ctm = child.getScreenCTM();

      if (!ctm || !inverse) continue;

      const local = inverse.multiply(ctm);

      dx = Math.max(dx, extent * Math.max(1, Math.hypot(local.a, local.c)));
      dy = Math.max(dy, extent * Math.max(1, Math.hypot(local.b, local.d)));
    }
  }

  const width = Math.abs(a * box.width) + Math.abs(c * box.height);
  const height = Math.abs(b * box.width) + Math.abs(d * box.height);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;

  return {
    height: height + 2 * dy,
    width: width + 2 * dx,
    x: a * cx + c * cy + e - width / 2 - dx,
    y: b * cx + d * cy + f - height / 2 - dy,
  };
}

// References outside the selected subtree are absent from the serialized
// clone. Walk local links once, including nested masks and clip paths.
function rasterScene(source: SVGGraphicsElement, box: BBox, observer: MutationObserver) {
  const wrapper = document.createElementNS(NS.SVG, 'svg');
  const defs = document.createElementNS(NS.SVG, 'defs');
  const ids = new Set(getReferencedIds(source));

  for (const id of ids) {
    const target = source.ownerDocument.getElementById(id);

    if (!target || source.contains(target) || !target.closest('defs')) continue;

    observer.observe(target, { attributes: true, characterData: true, childList: true, subtree: true });
    defs.appendChild(target.cloneNode(true));
    for (const dependency of getReferencedIds(target)) ids.add(dependency);
  }

  wrapper.setAttribute('width', String(box.width));
  wrapper.setAttribute('height', String(box.height));
  wrapper.setAttribute('viewBox', `${box.x} ${box.y} ${box.width} ${box.height}`);
  wrapper.setAttribute('preserveAspectRatio', 'none');

  if (defs.childElementCount) wrapper.appendChild(defs);

  // Relative lengths must use the original viewport, independent of
  // the crop bounds. A nested viewport adds no additional raster buffer.
  const viewport = source.viewportElement as null | SVGSVGElement;
  const view = viewport?.viewBox?.baseVal;
  const width = view?.width || viewport?.width?.baseVal.value;
  const height = view?.height || viewport?.height?.baseVal.value;

  if (width && height) {
    const frame = document.createElementNS(NS.SVG, 'svg');

    frame.setAttribute('width', String(width));
    frame.setAttribute('height', String(height));
    frame.setAttribute('overflow', 'visible');
    frame.appendChild(source.cloneNode(true));
    wrapper.appendChild(frame);
  } else {
    wrapper.appendChild(source.cloneNode(true));
  }

  return wrapper;
}

export async function rasterizeGenericSvgElement({
  isToSelect = true,
  parentCmd = new history.BatchCommand('Convert SVG to Image'),
  svgElement,
}: ConvertSvgToImageParams): Promise<ConvertToImageResult> {
  const parent = svgElement.parentNode;
  let stale = false;
  const observer = new MutationObserver(() => {
    stale = true;
  });

  try {
    if (!svgElement.isConnected) return undefined;

    const dimensions = rasterBounds(svgElement);

    if (!(dimensions.width > 0 && dimensions.height > 0)) return undefined;

    observer.observe(svgElement, { attributes: true, characterData: true, childList: true, subtree: true });

    const layer = getObjectLayer(svgElement)?.elem;
    const scale = getLayerDpmm(layer) / dpmm;
    const monochrome = layer?.getAttribute('data-fullcolor') !== '1';
    const wrapper = rasterScene(svgElement, dimensions, observer);
    const href = await getPngUrlFromSvg(wrapper, { monochrome, scale });

    if (
      stale ||
      observer.takeRecords().length ||
      !svgElement.isConnected ||
      svgElement.parentNode !== parent ||
      getObjectLayer(svgElement)?.elem !== layer ||
      getLayerDpmm(layer) / dpmm !== scale ||
      (layer?.getAttribute('data-fullcolor') !== '1') !== monochrome
    ) {
      return undefined;
    }

    return await createAndFinalizeImage({ dimensions, href, rasterized: true }, { isToSelect, parentCmd, svgElement });
  } catch (error) {
    console.error('Failed during SVG rasterization:', error);

    return undefined;
  } finally {
    observer.disconnect();
  }
}
