import { CanvasElements } from '@core/app/constants/canvasElements';
import { updateBitmapDisplay } from '@core/app/svgedit/bitmapInstances/display';
import { hasBitmapArtworkFilter, isBitmap, isBitmapUse } from '@core/app/svgedit/bitmapInstances/model';
import { resolveLocalHref } from '@core/app/svgedit/utils/href';
import updatePrintingColorFilter from '@core/helpers/color/printingColorFilter';
import updateImageDisplay from '@core/helpers/image/updateImageDisplay';
import symbolMaker from '@core/helpers/symbol-helper/symbolMaker';

const endByLayerSymbol = Symbol('end by_layer');
const endByColorSymbol = Symbol('end by_color');

// Paint servers carry geometry and transparency that a layer tint cannot replace.
const localPaint = /^url\(\s*['"]?#[^'")\s]+['"]?\s*\)/i;

// On file open a group may supply the only fill declaration on a cut outline.
// Read the nearest declaration without depending on a mounted, visible SVG.
function groupPaint(element: Element, key: 'fill' | 'fill-opacity') {
  let current: Element | null = element;

  while (current) {
    const value = (current as SVGElement).style?.getPropertyValue(key) || current.getAttribute(key);

    if (value && value !== 'inherit') return value;

    current = current.parentElement;

    if (!current || (current.localName !== 'g' && current.localName !== 'svg')) break;

    if (current.classList.contains('layer') || current.id === 'svgcontent') break;
  }

  return null;
}

export const applyBitmapFilter = (elem: Element, color: string, isFullColor: boolean) => {
  if (hasBitmapArtworkFilter(elem)) return;

  if (isFullColor) updatePrintingColorFilter(elem);
  else if (color === '#000') elem.removeAttribute('filter');
  else elem.setAttribute('filter', `url(#filter${color})`);
};

const setElementsColor = (
  elements: Element[],
  color: string,
  isFullColor = false,
  { preserveFillOpacity = false, preserveStrokeWidth = false } = {},
): Promise<void> => {
  const descendants: Array<Element | typeof endByColorSymbol | typeof endByLayerSymbol> = [...elements];
  let svgByColor = 0;
  let isWireFrame = false;
  const promises: Array<Promise<void>> = [];

  while (descendants.length > 0) {
    const elem = descendants.pop()!;

    if (elem === endByColorSymbol) {
      svgByColor -= 1;
    } else if (elem === endByLayerSymbol) {
      isWireFrame = false;
    } else {
      if (elem.nodeType !== 1) continue;

      if (CanvasElements.colorfulElems.includes(elem.tagName)) {
        if (!isFullColor) {
          const attrStroke = elem.getAttribute('stroke');
          const attrFill = groupPaint(elem, 'fill')?.trim().toLowerCase() ?? '';
          const attrFillOpacity = groupPaint(elem, 'fill-opacity');

          // remove stroke for self drawn elements, set stroke color for imported elements
          if (elem.tagName === 'text') {
            if (!preserveStrokeWidth) elem.setAttribute('stroke-width', '2');

            elem
              .querySelectorAll('tspan, textpath')
              .forEach((child) => child.setAttribute('vector-effect', 'non-scaling-stroke'));
          } else if (!preserveStrokeWidth) {
            elem.removeAttribute('stroke-width');
          }

          elem.setAttribute('vector-effect', 'non-scaling-stroke');

          if (
            ((isWireFrame && svgByColor === 0) || attrStroke) &&
            attrStroke !== 'none' &&
            !localPaint.test(attrStroke ?? '')
          ) {
            elem.setAttribute('stroke', color);
          }

          if (
            !localPaint.test(attrFill) &&
            !['#fff', '#ffffff', 'none', 'transparent'].includes(attrFill) &&
            Number.parseFloat(attrFillOpacity ?? '1') !== 0 &&
            !isWireFrame
          ) {
            elem.setAttribute('fill', color);

            if (!preserveFillOpacity || !attrFillOpacity) elem.setAttribute('fill-opacity', '1');
          } else if (['#fff', '#ffffff', 'transparent'].includes(attrFill)) {
            elem.setAttribute('fill', 'none');
            elem.setAttribute('fill-opacity', '0');
          }
        } else {
          elem.removeAttribute('vector-effect');

          if (elem.tagName === 'text') {
            elem.querySelectorAll('tspan, textpath').forEach((child) => child.removeAttribute('vector-effect'));
          }
        }
      } else if (isBitmap(elem)) {
        // Tint belongs to this layer change, not the asynchronous pixel
        // conversion. An older conversion may complete after a later change.
        applyBitmapFilter(elem, color, isFullColor);

        if (isBitmapUse(elem)) promises.push(updateBitmapDisplay(elem, isFullColor));
        else if (!elem.closest('#svg_defs')) promises.push(updateImageDisplay(elem as SVGImageElement));
      } else if (['g', 'svg', 'symbol'].includes(elem.tagName)) {
        if (elem.getAttribute('data-color')) {
          descendants.push(endByColorSymbol);
          svgByColor += 1;
        }

        descendants.push(...(elem.childNodes as unknown as Element[]));
      } else if (elem.tagName === 'use') {
        if (elem.getAttribute('data-wireframe')) {
          descendants.push(endByLayerSymbol);
          isWireFrame = true;
        }

        descendants.push(...(elem.childNodes as unknown as Element[]));

        const symbol = resolveLocalHref(elem, elem.getRootNode());

        if (symbol) {
          descendants.push(symbol);
        }

        const promise = symbolMaker.reRenderImageSymbol(elem as SVGUseElement);

        promises.push(promise);
      } else {
        // console.log(`setElementsColor: unsupported element type ${elem.tagName}`);
      }
    }
  }

  return new Promise<void>((resolve) => {
    Promise.allSettled(promises).then(() => {
      resolve();
    });
  });
};

export default setElementsColor;
