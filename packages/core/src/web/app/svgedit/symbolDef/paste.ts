import { v4 as uuid } from 'uuid';

import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import { symbolLayerKey } from './canvasLayers';
import { instanceSelector, SymbolAttr } from './constants';
import { isSymbolEditing } from './editMode/store';
import { getDefLayerGroups, getDefLayerNames, getSymbolDef, isSymbolInstance } from './getters';
import { fillInstanceGroup, getDefLayerGroup, getPartLayerName, syncInstanceParts } from './instance';
import { stripInstanceAttributes } from './unlinkSymbol';

const getInstanceParts = (copy: Element): Element[] => [
  ...(isSymbolInstance(copy) ? [copy] : []),
  ...copy.querySelectorAll(instanceSelector),
];

/** A linked paste follows the definition, even when the clipboard named a different layer. */
export const getPastedSymbolLayers = (copies: Array<Element | null | undefined>): Set<string> => {
  const names = new Set<string>();

  if (isSymbolEditing() || isInnerEngravingActive()) return names;

  const ids = new Set(
    copies.flatMap((copy) => (copy ? getInstanceParts(copy).map((part) => part.getAttribute(SymbolAttr.ref)) : [])),
  );

  for (const id of ids) {
    const def = getSymbolDef(id);

    if (def) getDefLayerNames(def).forEach((name) => names.add(symbolLayerKey(name)));
  }

  return names;
};

/** What the copies of one paste share: the parts of one copied instance become parts of one new instance */
export interface PasteSymbolContext {
  instanceIds: Map<string, string>;
}

export const createPasteSymbolContext = (): PasteSymbolContext => ({ instanceIds: new Map() });

/**
 * Prepares a pasted copy that is or contains instance groups, before it enters the document
 * (docs/prd/symbol.md S2):
 * - an instance whose definition is in this document gets a new instance id, the same for all its
 *   parts in one paste, and fresh children from the current definition, so a paste after an edit
 *   uses the edited content. A part copied from layer L is filled from the definition layer L;
 * - an instance without a definition here is pasted as a plain group. Pasting across tabs adds the
 *   definition first (clipboard symbol packages), so this is left for definitions deleted since;
 * - in the symbol edit mode and on the inner engraving canvas every instance is a plain group.
 *
 * @returns the layer the copy must be pasted on when it is an instance part or holds one: the
 * definition layer of the instance
 */
export const preparePastedSymbols = (copy: Element, context: PasteSymbolContext): null | string => {
  const groups = getInstanceParts(copy);
  const originLayer = copy.getAttribute('data-origin-layer');
  let targetLayerName: null | string = null;

  groups.forEach((group) => {
    const def = getSymbolDef(group.getAttribute(SymbolAttr.ref));
    const defLayerGroup = def ? (getDefLayerGroup(def, originLayer) ?? getDefLayerGroups(def)[0]) : undefined;

    // a symbol cannot contain a symbol, so what is pasted into one being edited is plain content
    if (!defLayerGroup || isSymbolEditing() || isInnerEngravingActive()) {
      stripInstanceAttributes(group);

      return;
    }

    const oldId = group.getAttribute(SymbolAttr.instance)!;
    const newId = context.instanceIds.get(oldId) ?? uuid();

    context.instanceIds.set(oldId, newId);
    group.setAttribute(SymbolAttr.instance, newId);
    fillInstanceGroup(group as SVGGElement, defLayerGroup);

    // the copy goes where its instance belongs, also when the instance is inside it (a group of an
    // instance and other elements): on another layer the instance would leave the group at the
    // next rebuild. The instances of one group were on one layer, so the first one tells.
    targetLayerName ??= symbolLayerKey(defLayerGroup.getAttribute(SymbolAttr.defLayer)!);
  });

  return targetLayerName;
};

/**
 * After the copies are in the document: makes the pasted instances match the layers of their
 * definitions, which may have changed since the copy (a layer added by an edit, a part whose layer
 * is gone). Replaced parts are swapped in `pasted`, in place.
 */
export const completePastedInstances = (pasted: Element[], batchCmd: IBatchCommand): void => {
  const byInstance = new Map<string, SVGGElement[]>();

  pasted.filter(isSymbolInstance).forEach((part) => {
    const id = part.getAttribute(SymbolAttr.instance)!;

    byInstance.set(id, [...(byInstance.get(id) ?? []), part]);
  });

  byInstance.forEach((parts) => {
    const def = getSymbolDef(parts[0].getAttribute(SymbolAttr.ref));

    if (!def) return;

    const defLayers = getDefLayerGroups(def).map((group) => symbolLayerKey(group.getAttribute(SymbolAttr.defLayer)!));
    const partLayers = parts.map(getPartLayerName);
    const matches =
      partLayers.length === defLayers.length && defLayers.every((layerName) => partLayers.includes(layerName));

    if (matches) return;

    const synced = syncInstanceParts(parts, def, batchCmd);
    const index = pasted.indexOf(parts[0]);

    parts.forEach((part) => pasted.splice(pasted.indexOf(part), 1));
    pasted.splice(Math.min(index, pasted.length), 0, ...synced);
  });
};
