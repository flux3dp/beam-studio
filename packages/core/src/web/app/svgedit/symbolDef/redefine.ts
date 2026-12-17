import progressCaller from '@core/app/actions/progress-caller';
import history from '@core/app/svgedit/history/history';
import selectionManager from '@core/app/svgedit/selection';
import i18n from '@core/helpers/i18n';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import { SymbolAttr } from './constants';
import { getDefLayerGroups, getInstanceGroups } from './getters';
import { removeGroupIds, syncInstanceParts } from './instance';

/** Instances above this count are rebuilt with a progress bar (docs/prd/symbol.md §7) */
const PROGRESS_THRESHOLD = 20;
const PROGRESS_ID = 'symbol-apply';

/** The instances of `defId`, each as the list of its parts */
export const getInstancesOf = (defId: string): SVGGElement[][] => {
  const byId = new Map<string, SVGGElement[]>();

  getInstanceGroups(defId).forEach((group) => {
    const id = group.getAttribute(SymbolAttr.instance)!;

    byId.set(id, [...(byId.get(id) ?? []), group]);
  });

  return Array.from(byId.values());
};

/**
 * Rebuilds every instance of `def` from its current content, one part per definition layer
 * (`syncInstanceParts`), with a progress bar above `PROGRESS_THRESHOLD` instances
 *
 * @returns the number of instances rebuilt
 */
export const rebuildInstances = async (def: SVGSymbolElement, batchCmd: IBatchCommand): Promise<number> => {
  const instances = getInstancesOf(def.getAttribute(SymbolAttr.def)!);
  const showProgress = instances.length > PROGRESS_THRESHOLD;

  if (showProgress) {
    await progressCaller.openSteppingProgress({ id: PROGRESS_ID, message: i18n.lang.symbol.applying });
  }

  for (let i = 0; i < instances.length; i += 1) {
    syncInstanceParts(instances[i], def, batchCmd);

    if (showProgress && i % 10 === 0) {
      progressCaller.update(PROGRESS_ID, { percentage: Math.round((100 * i) / instances.length) });
      // let the bar paint
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  if (showProgress) progressCaller.popById(PROGRESS_ID);

  return instances.length;
};

/**
 * Replaces the content of `def` with `newDefLayerGroups` and rebuilds every instance from it: parts
 * follow the layers of the new content (docs/prd/symbol.md §5.1, §5.6 apply).
 *
 * @returns the number of instances rebuilt
 */
export const redefineSymbol = async (
  def: SVGSymbolElement,
  newDefLayerGroups: SVGGElement[],
  batchCmd: IBatchCommand,
): Promise<number> => {
  // the parts of a selected multi-layer instance sit in the temp group of the selection, not on
  // their layers: rebuilt from there they would count as parts on the wrong layer, and be recorded
  // with a parent that is gone by the time of an undo (replace from the library, cross-tab paste)
  selectionManager.ungroupAllTempGroup();
  selectionManager.clearSelection();

  // rewritten, it is no longer the clipboard symbol a paste added it from: the next paste of that
  // one adds its own definition instead of using this (clipboard.ts)
  if (def.hasAttribute(SymbolAttr.origin)) {
    const origin = def.getAttribute(SymbolAttr.origin);

    def.removeAttribute(SymbolAttr.origin);
    batchCmd.addSubCommand(new history.ChangeElementCommand(def, { [SymbolAttr.origin]: origin }));
  }

  getDefLayerGroups(def).forEach((group) => {
    const { nextSibling, parentNode } = group;

    group.remove();
    batchCmd.addSubCommand(new history.RemoveElementCommand(group, nextSibling!, parentNode!));
  });
  newDefLayerGroups.forEach((group) => {
    // edit mode content may carry them, eg. a pasted cross-layer group
    removeGroupIds(group);
    def.appendChild(group);
    batchCmd.addSubCommand(new history.InsertElementCommand(group));
  });

  return rebuildInstances(def, batchCmd);
};
