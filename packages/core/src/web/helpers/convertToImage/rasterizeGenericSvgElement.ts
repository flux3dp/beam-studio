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

// Keep all reads ahead of insertion. Browser getBBox includes descendants'
// transforms, but omits the element's own transform and painted stroke.
function strokePadding(element: SVGGraphicsElement) {
  const style = getComputedStyle(element);

  if (style.stroke === 'none' || style.display === 'none' || style.visibility === 'hidden') return 0;

  const half = Number.parseFloat(style.strokeWidth) / 2;

  if (!Number.isFinite(half) || half <= 0) return 0;

  if (style.strokeLinejoin === 'miter' && element.matches('path,polygon,polyline')) {
    return half * Math.max(1, Number(style.strokeMiterlimit));
  }

  return style.strokeLinecap === 'square' ? Math.SQRT2 * half : half;
}

function rasterBounds(source: SVGGraphicsElement): BBox {
  const box = source.getBBox();
  const { a, b, c, d, e, f } = renderedLocalMatrix(source);
  let padding = strokePadding(source);

  if (source.localName === 'g') {
    for (const child of source.querySelectorAll<SVGGraphicsElement>('[stroke],[stroke-width],[style*="stroke"]')) {
      if (!child.closest('defs')) padding = Math.max(padding, strokePadding(child));
    }
  }

  const width = Math.abs(a * box.width) + Math.abs(c * box.height);
  const height = Math.abs(b * box.width) + Math.abs(d * box.height);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const dx = padding * Math.max(1, Math.abs(a) + Math.abs(c));
  const dy = padding * Math.max(1, Math.abs(b) + Math.abs(d));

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

  wrapper.appendChild(source.cloneNode(true));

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
