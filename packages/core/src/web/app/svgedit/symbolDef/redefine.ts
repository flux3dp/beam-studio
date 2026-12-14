import progressCaller from '@core/app/actions/progress-caller';
import history from '@core/app/svgedit/history/history';
import layerManager from '@core/app/svgedit/layer/layerManager';
import updateElementColor from '@core/helpers/color/updateElementColor';
import i18n from '@core/helpers/i18n';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import { SymbolAttr } from './constants';
import { getDefLayerGroups, getInstanceGroups } from './getters';
import { fillInstanceGroup, removeGroupIds } from './instance';

/** Instances above this count are rebuilt with a progress bar (docs/prd/symbol.md §7) */
const PROGRESS_THRESHOLD = 20;
const PROGRESS_ID = 'symbol-apply';

const rebuildInstances = async (
  defId: string,
  defLayerGroup: SVGGElement,
  layerChanged: boolean,
  batchCmd: IBatchCommand,
): Promise<number> => {
  const layerName = defLayerGroup.getAttribute(SymbolAttr.defLayer)!;
  const targetLayer = layerManager.getLayerElementByName(layerName);
  const groups = getInstanceGroups(defId);
  const showProgress = groups.length > PROGRESS_THRESHOLD;

  if (showProgress) {
    await progressCaller.openSteppingProgress({ id: PROGRESS_ID, message: i18n.lang.symbol.applying });
  }

  for (let i = 0; i < groups.length; i += 1) {
    const group = groups[i];
    // the group itself is replaced, which keeps the commands to one insert and one remove per
    // instance however much content it has
    const replacement = group.cloneNode(false) as SVGGElement;
    const { nextSibling, parentNode } = group;

    fillInstanceGroup(replacement, defLayerGroup);

    if (layerChanged && targetLayer) targetLayer.appendChild(replacement);
    else parentNode!.insertBefore(replacement, group);

    group.remove();
    batchCmd.addSubCommand(new history.RemoveElementCommand(group, nextSibling!, parentNode!));
    batchCmd.addSubCommand(new history.InsertElementCommand(replacement));
    updateElementColor(replacement);

    if (showProgress && i % 10 === 0) {
      progressCaller.update(PROGRESS_ID, { percentage: Math.round((100 * i) / groups.length) });
      // let the bar paint
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  if (showProgress) progressCaller.popById(PROGRESS_ID);

  return new Set(groups.map((group) => group.getAttribute(SymbolAttr.instance))).size;
};

/**
 * Replaces the content of `def` with `newDefLayerGroup` and rebuilds every instance from it, moving
 * them when the layer of the definition changes (docs/prd/symbol.md §5.1, §5.6 apply).
 *
 * @returns the number of instances rebuilt
 */
export const redefineSymbol = async (
  def: SVGSymbolElement,
  newDefLayerGroup: SVGGElement,
  batchCmd: IBatchCommand,
): Promise<number> => {
  const oldDefLayerGroups = getDefLayerGroups(def);

  // edit mode content may carry them, eg. a pasted cross-layer group moved onto one layer
  removeGroupIds(newDefLayerGroup);

  const layerChanged =
    oldDefLayerGroups[0]?.getAttribute(SymbolAttr.defLayer) !== newDefLayerGroup.getAttribute(SymbolAttr.defLayer);

  oldDefLayerGroups.forEach((group) => {
    const { nextSibling, parentNode } = group;

    group.remove();
    batchCmd.addSubCommand(new history.RemoveElementCommand(group, nextSibling!, parentNode!));
  });
  def.appendChild(newDefLayerGroup);
  batchCmd.addSubCommand(new history.InsertElementCommand(newDefLayerGroup));

  return rebuildInstances(def.getAttribute(SymbolAttr.def)!, newDefLayerGroup, layerChanged, batchCmd);
};
