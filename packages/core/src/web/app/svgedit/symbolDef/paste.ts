import { v4 as uuid } from 'uuid';

import { instanceSelector, SymbolAttr } from './constants';
import { isSymbolEditing } from './editMode/store';
import { getDefLayerGroups, getSymbolDef, isSymbolInstance } from './getters';
import { fillInstanceGroup } from './instance';
import { stripInstanceAttributes } from './unlinkSymbol';

/**
 * Prepares a pasted copy that is or contains instance groups, before it enters the document
 * (docs/prd/symbol.md S2):
 * - an instance whose definition is in this document gets a new instance id and fresh children
 *   from the current definition, so a paste after an edit uses the edited content;
 * - an instance without a definition here (copied in another tab, or the symbol was deleted) is
 *   pasted as a plain group until cross-tab paste carries the definition (PR 4);
 * - in the symbol edit mode every instance is pasted as a plain group.
 *
 * V1 definitions have one layer group, so an instance group is always built from that one.
 *
 * @returns the layer the copy must be pasted on when it is an instance: the layer of its definition
 */
export const preparePastedSymbols = (copy: Element): null | string => {
  const groups = [...(isSymbolInstance(copy) ? [copy] : []), ...Array.from(copy.querySelectorAll(instanceSelector))];
  let targetLayerName: null | string = null;

  groups.forEach((group) => {
    const def = getSymbolDef(group.getAttribute(SymbolAttr.ref));
    const defLayerGroup = def ? getDefLayerGroups(def)[0] : undefined;

    // a symbol cannot contain a symbol, so what is pasted into one being edited is plain content
    if (!defLayerGroup || isSymbolEditing()) {
      stripInstanceAttributes(group);

      return;
    }

    group.setAttribute(SymbolAttr.instance, uuid());
    fillInstanceGroup(group as SVGGElement, defLayerGroup);

    if (group === copy) targetLayerName = defLayerGroup.getAttribute(SymbolAttr.defLayer);
  });

  return targetLayerName;
};
