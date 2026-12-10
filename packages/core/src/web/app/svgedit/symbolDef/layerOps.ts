import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import alertConstants from '@core/app/constants/alert-constants';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import history from '@core/app/svgedit/history/history';
import i18n from '@core/helpers/i18n';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import { SymbolAttr } from './constants';
import { getDefLayerGroups, getInstanceGroups, getSymbolDefs, getSymbolName, isSymbolInstance } from './getters';
import { unlinkInstanceGroup } from './unlinkSymbol';

/**
 * Hooks of the layer operations on the symbols that use the layer (docs/prd/symbol.md §5.7, S7).
 * V1 definitions have one layer group, so a definition is either untouched or wholly on the layer.
 */

const getDefLayerGroupsOn = (layerNames: string[]): SVGGElement[] =>
  getSymbolDefs().flatMap((def) =>
    getDefLayerGroups(def).filter((group) => layerNames.includes(group.getAttribute(SymbolAttr.defLayer)!)),
  );

/** Rewrites the layer name of the definition layer groups on `from` to `to` */
export const renameSymbolLayers = (from: string[], to: string): IBatchCommand | null => {
  const groups = getDefLayerGroupsOn(from.filter((name) => name !== to));

  if (!groups.length) return null;

  const batchCmd = new history.BatchCommand('Rename Symbol Layer');

  groups.forEach((group) => {
    const old = group.getAttribute(SymbolAttr.defLayer);

    group.setAttribute(SymbolAttr.defLayer, to);
    batchCmd.addSubCommand(new history.ChangeElementCommand(group, { [SymbolAttr.defLayer]: old }));
  });

  return batchCmd;
};

interface AffectedSymbol {
  defId: string;
  instances: number;
  name: string;
}

/** The definitions whose content is on `layerNames`; in V1 all of them become empty */
export const getSymbolsOnLayers = (layerNames: string[]): AffectedSymbol[] =>
  getDefLayerGroupsOn(layerNames).map((group) => {
    const def = group.parentElement!;
    const defId = def.getAttribute(SymbolAttr.def)!;
    const instanceIds = new Set(getInstanceGroups(defId).map((instance) => instance.getAttribute(SymbolAttr.instance)));

    return { defId, instances: instanceIds.size, name: getSymbolName(def) };
  });

/**
 * Asks before layers holding symbols are deleted (docs/prd/symbol.md §5.11 G)
 *
 * @returns whether the delete may go on
 */
export const confirmDeleteSymbolLayers = async (layerNames: string[]): Promise<boolean> => {
  const affected = getSymbolsOnLayers(layerNames);

  if (!affected.length) return true;

  const t = i18n.lang.symbol;
  const instances = affected.reduce((sum, { instances: count }) => sum + count, 0);
  const message = sprintf(
    t.delete_layer_confirm,
    layerNames.join(', '),
    affected.length,
    instances,
    affected.map(({ name }) => name).join(', '),
  );

  return new Promise((resolve) => {
    alertCaller.popUp({
      buttonType: alertConstants.CONFIRM_CANCEL,
      id: 'symbol-delete-layer',
      message,
      onCancel: () => resolve(false),
      onClose: () => resolve(false),
      onConfirm: () => resolve(true),
    });
  });
};

/**
 * Removes the definitions emptied by deleting `layerNames`, with the instances that are not inside
 * those layers (instances on them go with the layer)
 */
export const removeSymbolsOnLayers = (layerNames: string[], batchCmd: IBatchCommand): void => {
  getSymbolsOnLayers(layerNames).forEach(({ defId }) => {
    const def = getDefLayerGroupsOn(layerNames).find(
      (group) => group.parentElement!.getAttribute(SymbolAttr.def) === defId,
    )!.parentElement!;

    getInstanceGroups(defId).forEach((group) => {
      const { nextSibling, parentNode } = group;

      group.remove();
      batchCmd.addSubCommand(new history.RemoveElementCommand(group, nextSibling!, parentNode!));
    });

    const { nextSibling, parentNode } = def;

    def.remove();
    batchCmd.addSubCommand(new history.RemoveElementCommand(def, nextSibling!, parentNode!));
  });
};

export type MoveInstanceChoice = 'cancel' | 'rewrite' | 'stay';

/** Asks what moving instances to `destLayer` means (docs/prd/symbol.md §5.11 C); the preference may answer it */
export const askMoveInstances = (destLayer: string): Promise<MoveInstanceChoice> => {
  const t = i18n.lang.symbol;
  const preference = useGlobalPreferenceStore.getState()['symbol-move-layer'] ?? 'ask';

  if (preference !== 'ask') return Promise.resolve(preference);

  return new Promise((resolve) => {
    alertCaller.popUp({
      buttonLabels: [t.move_rewrite, t.move_stay, i18n.lang.alert.cancel],
      callbacks: [() => resolve('rewrite'), () => resolve('stay'), () => resolve('cancel')],
      id: 'symbol-move-layer',
      message: sprintf(t.move_instance_confirm, destLayer),
      onClose: () => resolve('cancel'),
      primaryButtonIndex: 0,
    });
  });
};

/**
 * Moves the definitions of `instances` to `destLayer`: rewrites their layer name and returns every
 * instance group of them, which the caller moves to the layer with the rest
 */
export const rewriteSymbolLayer = (instances: Element[], destLayer: string, batchCmd: IBatchCommand): SVGGElement[] => {
  const defIds = new Set(instances.filter(isSymbolInstance).map((elem) => elem.getAttribute(SymbolAttr.ref)!));
  const groups: SVGGElement[] = [];

  defIds.forEach((defId) => {
    const def = getSymbolDefs().find((elem) => elem.getAttribute(SymbolAttr.def) === defId);

    if (!def) return;

    getDefLayerGroups(def).forEach((group) => {
      const old = group.getAttribute(SymbolAttr.defLayer);

      if (old === destLayer) return;

      group.setAttribute(SymbolAttr.defLayer, destLayer);
      batchCmd.addSubCommand(new history.ChangeElementCommand(group, { [SymbolAttr.defLayer]: old }));
    });
    groups.push(...getInstanceGroups(defId));
  });

  return groups;
};

/**
 * Asks before a pass-through slice when the canvas has instances (docs/prd/symbol.md §5.11 D) and
 * unlinks them all: the slice copies content into several clip groups, which would duplicate
 * instance ids
 *
 * @returns false when the user cancels
 */
export const prepareSymbolsForSlice = async (batchCmd: IBatchCommand): Promise<boolean> => {
  const groups = getInstanceGroups();

  if (!groups.length) return true;

  const ok = await new Promise<boolean>((resolve) => {
    alertCaller.popUp({
      buttonType: alertConstants.CONFIRM_CANCEL,
      id: 'symbol-slice',
      message: i18n.lang.symbol.slice_confirm,
      onCancel: () => resolve(false),
      onClose: () => resolve(false),
      onConfirm: () => resolve(true),
    });
  });

  if (!ok) return false;

  groups.forEach((group) => batchCmd.addSubCommand(unlinkInstanceGroup(group)));

  return true;
};
