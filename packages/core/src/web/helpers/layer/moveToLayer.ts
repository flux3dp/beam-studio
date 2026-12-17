import history from '@core/app/svgedit/history/history';
import HistoryCommandFactory from '@core/app/svgedit/history/HistoryCommandFactory';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import { instanceSelector, SymbolAttr } from '@core/app/svgedit/symbolDef/constants';
import {
  getDefLayerNames,
  getGroupsOfInstance,
  getSymbolDef,
  isSymbolInstance,
} from '@core/app/svgedit/symbolDef/getters';
import { askMoveInstances, rewriteSymbolLayer } from '@core/app/svgedit/symbolDef/layerOps';
import updateElementColor from '@core/helpers/color/updateElementColor';
import type { IBatchCommand } from '@core/interfaces/IHistory';

const moveElementsToLayer = (layerName: string, elements: SVGElement[]): IBatchCommand | null => {
  const layer = layerManager.getLayerByName(layerName);

  if (!layer) {
    return null;
  }

  const batchCmd = HistoryCommandFactory.createBatchCommand('Move Elements to Layer');

  elements.forEach((element) => {
    if (!element) {
      return;
    }

    const descendants = [element, ...element.querySelectorAll('*')] as Element[];

    descendants.forEach((descendant) => {
      descendant.removeAttribute('data-original-layer');
    });

    const oldNextSibling = element.nextSibling;
    const oldParent = element.parentNode!;

    layer.appendChildren([element]);
    updateElementColor(element);
    batchCmd.addSubCommand(new history.MoveElementCommand(element, oldNextSibling, oldParent));
  });

  return batchCmd;
};

/** Whether the symbol of `instance` is on another layer than `layerName`, or on more than that one */
const isLeaving = (instance: Element, layerName: string): boolean => {
  const def = getSymbolDef(instance.getAttribute(SymbolAttr.ref));

  if (!def) return true;

  const names = getDefLayerNames(def);

  return names.length !== 1 || names[0] !== layerName;
};

/** Instances among `elems` whose symbol is on another layer than `layerName` */
const getInstancesLeaving = (elems: Element[], layerName: string): SVGGElement[] =>
  elems.filter(isSymbolInstance).filter((elem) => isLeaving(elem, layerName));

/** The instances inside each plain element of `elems` (a group) whose symbol is on another layer than `layerName` */
const getNestedInstancesLeaving = (elems: Element[], layerName: string): Map<Element, Element[]> =>
  new Map(
    elems
      .filter((elem) => !isSymbolInstance(elem))
      .map(
        (elem) =>
          [
            elem,
            Array.from(elem.querySelectorAll(instanceSelector)).filter((nested) => isLeaving(nested, layerName)),
          ] as const,
      )
      .filter(([, nested]) => nested.length > 0),
  );

// Resolve the user's symbol policy before creating a destination layer or moving any artwork.
export const moveWithSymbols = async (
  selectedElements: SVGElement[],
  layerName: string,
  batchCmd: IBatchCommand,
  prepareDestination?: () => string,
): Promise<null | { elements: SVGElement[]; layerName: string }> => {
  const leaving = getInstancesLeaving(selectedElements, layerName);
  // an instance inside a group goes where the group goes, so the group is asked about as well
  const nestedLeaving = getNestedInstancesLeaving(selectedElements, layerName);
  let elements: SVGElement[] = selectedElements;
  let staying: Element[] = [];
  let isRewriting = false;

  // an instance stays on the layer of its symbol: either the symbol moves with all its instances,
  // or the instances stay, and with them the groups they are in (docs/prd/symbol.md §5.11 C)
  if (leaving.length || nestedLeaving.size) {
    const choice = await askMoveInstances(layerName);

    if (choice === 'cancel') return null;

    isRewriting = choice === 'rewrite';
    staying = isRewriting ? [] : Array.from(nestedLeaving.keys());
    // the instances are rebuilt on the layer, so they are not moved
    elements = selectedElements.filter((elem) => !leaving.includes(elem as SVGGElement) && !staying.includes(elem));
  }

  if (!isRewriting && !elements.length) return null;

  const destination = prepareDestination?.() ?? layerName;
  const moveCmd = moveElementsToLayer(destination, elements);

  if (moveCmd && !moveCmd.isEmpty()) batchCmd.addSubCommand(moveCmd);

  // after the move: an instance inside a moved group is then on the layer already and is rebuilt
  // where it is, inside its group
  if (isRewriting) {
    await rewriteSymbolLayer([...leaving, ...Array.from(nestedLeaving.values()).flat()], destination, batchCmd);
  }

  // rebuilt instances are new elements: the selection takes the current parts of the instances
  const instanceIds = new Set(leaving.map((elem) => elem.getAttribute(SymbolAttr.instance)!));

  return {
    elements: [
      ...elements,
      ...staying,
      ...Array.from(instanceIds).flatMap((id) => getGroupsOfInstance(id)),
    ] as SVGElement[],
    layerName: destination,
  };
};

export const moveSelectedToLayer = async (layerName: string): Promise<boolean> => {
  const selected = selectionManager.getSelectedElements(true);
  const batchCmd = HistoryCommandFactory.createBatchCommand('Move Elements to Layer');
  const result = await moveWithSymbols(selected, layerName, batchCmd);

  if (!batchCmd.isEmpty()) undoManager.addCommandToHistory(batchCmd);

  selectionManager.multiSelect(result?.elements ?? selected);

  return !!result;
};

export default moveElementsToLayer;
