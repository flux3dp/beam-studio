import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';

import { containsSymbolInstance } from './getters';

export type ConvertBlockReason = 'contains_symbol' | 'empty' | 'inner_engraving' | 'no_layer' | 'pass_through';

/** Why `elems` cannot become a symbol, or null when they can (docs/prd/symbol.md §4.1 S1) */
export const getConvertBlockReason = (elems: Element[]): ConvertBlockReason | null => {
  if (!elems.length) return 'empty';

  // the 3D canvas keeps its objects in the stl store too, which the edit mode cannot set aside
  if (isInnerEngravingActive()) return 'inner_engraving';

  if (elems.some(containsSymbolInstance)) return 'contains_symbol';

  if (elems.some((elem) => elem.hasAttribute('data-pass-through') || elem.querySelector('[data-pass-through]'))) {
    return 'pass_through';
  }

  if (elems.some((elem) => !getObjectLayer(elem as SVGElement))) return 'no_layer';

  return null;
};
