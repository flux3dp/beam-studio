import { fullColorModules, printingModules, UVModules } from '@core/app/constants/layer-module/layer-modules';
import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { renderedLocalMatrix } from '@core/app/svgedit/utils/renderedLocalMatrix';

/**
 * Only a transformed layer needs an explicit frame. Reading a rendered
 * matrix is unnecessary on the ordinary untransformed canvas.
 */
export const layerFrame = (layer: SVGElement): DOMMatrix | undefined => {
  if (!layer.hasAttribute('transform')) {
    const { style } = layer;

    if (!style.transform && !style.scale && !style.rotate && !style.translate) return undefined;
  }

  return renderedLocalMatrix(layer);
};

export const prependFrame = (element: Element, { a, b, c, d, e, f }: DOMMatrix): string =>
  `matrix(${a} ${b} ${c} ${d} ${e} ${f}) ${element.getAttribute('transform') ?? ''}`.trim();

/**
 * An ordinary laser layer the user can edit and see. Printing and UV layers keep colour data
 * the artwork would lose, and hidden or locked layers are not what the user is working on.
 */
export const isUsableLaserLayer = (layer: Element | null | undefined): boolean => {
  if (!layer) return false;

  if (layer.getAttribute('display') === 'none' || layer.getAttribute('data-lock') === 'true') return false;

  if (layer.getAttribute('data-fullcolor') === '1') return false;

  const module = Number.parseInt(layer.getAttribute('data-module') ?? '', 10) as LayerModuleType;

  return !(printingModules.has(module) || fullColorModules.has(module) || UVModules.has(module));
};
