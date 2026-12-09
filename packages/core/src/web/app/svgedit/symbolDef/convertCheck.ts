import { getObjectLayer } from '@core/helpers/layer/layer-helper';

import { containsSymbolInstance } from './getters';

export type ConvertBlockReason = 'contains_symbol' | 'empty' | 'multi_layer' | 'pass_through';

/** Why `elems` cannot become a symbol, or null when they can (docs/prd/symbol.md §4.1 S1) */
export const getConvertBlockReason = (elems: Element[]): ConvertBlockReason | null => {
  if (!elems.length) return 'empty';

  if (elems.some(containsSymbolInstance)) return 'contains_symbol';

  if (elems.some((elem) => elem.hasAttribute('data-pass-through') || elem.querySelector('[data-pass-through]'))) {
    return 'pass_through';
  }

  const layerNames = new Set(elems.map((elem) => getObjectLayer(elem as SVGElement)?.title ?? null));

  if (layerNames.size !== 1 || layerNames.has(null)) return 'multi_layer';

  return null;
};
