import history from '@core/app/svgedit/history/history';
import HistoryCommandFactory from '@core/app/svgedit/history/HistoryCommandFactory';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import { SymbolAttr } from '@core/app/svgedit/symbolDef/constants';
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

/** Instances among `elems` whose symbol is on another layer than `layerName` */
const getInstancesLeaving = (elems: Element[], layerName: string): SVGGElement[] =>
  elems.filter(isSymbolInstance).filter((elem) => {
    const def = getSymbolDef(elem.getAttribute(SymbolAttr.ref));

    if (!def) return true;

    const names = getDefLayerNames(def);

    return names.length !== 1 || names[0] !== layerName;
  });

export const moveSelectedToLayer = async (layerName: string): Promise<void> => {
  const selectedElements = selectionManager.getSelectedElements(true);
  const leaving = getInstancesLeaving(selectedElements, layerName);
  const batchCmd = HistoryCommandFactory.createBatchCommand('Move Elements to Layer');
  let elements: SVGElement[] = selectedElements;

  // an instance stays on the layer of its symbol: either the symbol moves with all its instances,
  // or the instances stay (docs/prd/symbol.md §5.11 C)
  if (leaving.length) {
    const choice = await askMoveInstances(layerName);

    if (choice === 'cancel') return;

    elements = selectedElements.filter((elem) => !leaving.includes(elem as SVGGElement));

    // the instances are rebuilt on the layer, so they are not moved
    if (choice === 'rewrite') await rewriteSymbolLayer(leaving, layerName, batchCmd);
  }

  const moveCmd = moveElementsToLayer(layerName, elements);

  if (moveCmd && !moveCmd.isEmpty()) batchCmd.addSubCommand(moveCmd);

  if (!batchCmd.isEmpty()) {
    undoManager.addCommandToHistory(batchCmd);
  }

  // rebuilt instances are new elements: the selection takes the current parts of the instances
  const instanceIds = new Set(leaving.map((elem) => elem.getAttribute(SymbolAttr.instance)!));

  selectionManager.multiSelect([
    ...elements,
    ...Array.from(instanceIds).flatMap((id) => getGroupsOfInstance(id)),
  ] as SVGElement[]);
};

export default moveElementsToLayer;
