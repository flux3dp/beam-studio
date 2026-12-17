import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import alertConstants from '@core/app/constants/alert-constants';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import history from '@core/app/svgedit/history/history';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import i18n from '@core/helpers/i18n';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import { SymbolAttr } from './constants';
import {
  countInstances,
  getDefLayerGroups,
  getDefLayerNames,
  getInstanceGroups,
  getSymbolDefs,
  getSymbolName,
  isSymbolInstance,
} from './getters';
import { getPartLayerName } from './instance';
import { rebuildInstances } from './redefine';
import { unlinkInstanceGroup } from './unlinkSymbol';
import { escapeHtml } from './utils/escapeHtml';

/**
 * Hooks of the layer operations on the symbols that use the layer (docs/prd/symbol.md §5.7, S7). A
 * definition has one layer group per layer its content is on; an instance has one part per group.
 */

const getDefLayerGroupsOn = (layerNames: string[]): SVGGElement[] =>
  getSymbolDefs().flatMap((def) =>
    getDefLayerGroups(def).filter((group) => layerNames.includes(group.getAttribute(SymbolAttr.defLayer)!)),
  );

/** The definitions with a layer group on `layerNames` */
export const getSymbolDefsOnLayers = (layerNames: string[]): SVGSymbolElement[] =>
  Array.from(
    new Set(getDefLayerGroupsOn(layerNames).map((group) => group.parentElement as unknown as SVGSymbolElement)),
  );

/** Rewrites the layer name of the definition layer groups on `from` to `to` */
export const renameSymbolLayers = (from: string[], to: string, trackLocalNames = false): IBatchCommand | null => {
  const groups = getDefLayerGroupsOn(from.filter((name) => name !== to));

  const batchCmd = new history.BatchCommand('Rename Symbol Layer');

  if (trackLocalNames) {
    const previous = from[0];
    const names = new Map(getSymbolDefs().map((def) => [def.getAttribute(SymbolAttr.def), getDefLayerNames(def)]));

    // Renaming a placed copy must not rename the definition's layer on another canvas.
    // Keep the source key on locally renamed parts, including copies of a renamed source.
    for (const part of getInstanceGroups()) {
      const layer = getPartLayerName(part);
      const sources = names.get(part.getAttribute(SymbolAttr.ref));
      const slot = part.getAttribute(SymbolAttr.slot);

      if (!layer || !sources) continue;

      const original =
        slot ??
        sources.find((name) => toDisplayLayerName(name) === toDisplayLayerName(layer === to ? previous : layer));

      if (!original || (layer !== to && original !== previous)) continue;

      const source = original === previous ? to : original;
      const next = toDisplayLayerName(layer) === toDisplayLayerName(source) ? null : source;

      if (next === slot) continue;

      if (next) part.setAttribute(SymbolAttr.slot, next);
      else part.removeAttribute(SymbolAttr.slot);

      batchCmd.addSubCommand(new history.ChangeElementCommand(part, { [SymbolAttr.slot]: slot }));
    }
  }

  groups.forEach((group) => {
    const old = group.getAttribute(SymbolAttr.defLayer);

    group.setAttribute(SymbolAttr.defLayer, to);
    batchCmd.addSubCommand(new history.ChangeElementCommand(group, { [SymbolAttr.defLayer]: old }));
  });

  return batchCmd.isEmpty() ? null : batchCmd;
};

interface AffectedSymbol {
  def: SVGSymbolElement;
  /** whether all its content is on the layers, so that it becomes empty */
  emptied: boolean;
  instances: number;
  name: string;
}

/** The definitions with content on `layerNames` */
export const getSymbolsOnLayers = (layerNames: string[]): AffectedSymbol[] =>
  getSymbolDefs()
    .filter((def) =>
      getDefLayerGroups(def).some((group) => layerNames.includes(group.getAttribute(SymbolAttr.defLayer)!)),
    )
    .map((def) => ({
      def,
      emptied: getDefLayerGroups(def).every((group) => layerNames.includes(group.getAttribute(SymbolAttr.defLayer)!)),
      instances: countInstances(def.getAttribute(SymbolAttr.def)!),
      name: getSymbolName(def),
    }));

/**
 * Asks before layers holding symbols are deleted (docs/prd/symbol.md §5.11 G)
 *
 * @returns whether the delete may go on
 */
export const confirmDeleteSymbolLayers = async (layerNames: string[]): Promise<boolean> => {
  const affected = getSymbolsOnLayers(layerNames);

  if (!affected.length) return true;

  const t = i18n.lang.symbol;
  const sum = (list: AffectedSymbol[]) => list.reduce((total, { instances }) => total + instances, 0);
  const emptied = affected.filter((symbol) => symbol.emptied);
  const lines = [
    sprintf(t.delete_layer_confirm, layerNames.map(escapeHtml).join(', '), affected.length, sum(affected)),
  ];

  if (emptied.length) {
    lines.push(sprintf(t.delete_layer_emptied, emptied.map(({ name }) => escapeHtml(name)).join(', '), sum(emptied)));
  }

  return new Promise((resolve) => {
    alertCaller.popUp({
      buttonType: alertConstants.CONFIRM_CANCEL,
      id: 'symbol-delete-layer',
      message: lines.join('\n'),
      onCancel: () => resolve(false),
      onClose: () => resolve(false),
      onConfirm: () => resolve(true),
    });
  });
};

// On a secondary canvas a layer can hold a copy without being the definition's source.
// A merge there must not rewrite other canvases or leave a link that reverses the merge.
export const preparePlacedSymbolsForMerge = async (removed: string[], batch: IBatchCommand): Promise<boolean> => {
  const parts = getInstanceGroups();
  const sources = new Set(getSymbolDefsOnLayers(removed).map((def) => def.getAttribute(SymbolAttr.def)));
  const ids = new Set(
    parts
      .filter(
        (part) => removed.includes(getPartLayerName(part) ?? '') && !sources.has(part.getAttribute(SymbolAttr.ref)),
      )
      .map((part) => part.getAttribute(SymbolAttr.instance)),
  );

  if (!ids.size) return true;

  const confirmed = await new Promise<boolean>((resolve) => {
    alertCaller.popUp({
      buttonType: alertConstants.CONFIRM_CANCEL,
      id: 'symbol-merge-layer',
      message: i18n.lang.symbol.merge_unlink,
      onCancel: () => resolve(false),
      onClose: () => resolve(false),
      onConfirm: () => resolve(true),
    });
  });

  if (!confirmed) return false;

  for (const part of parts) {
    if (ids.has(part.getAttribute(SymbolAttr.instance))) batch.addSubCommand(unlinkInstanceGroup(part));
  }

  return true;
};

const removeElement = (elem: Element, batchCmd: IBatchCommand): void => {
  const { nextSibling, parentNode } = elem;

  elem.remove();
  batchCmd.addSubCommand(new history.RemoveElementCommand(elem, nextSibling!, parentNode!));
};

/**
 * Takes the content on `layerNames` out of the definitions. A definition left empty is removed with
 * its instances; the instance parts on the layers go with the layers.
 */
export const removeSymbolsOnLayers = (layerNames: string[], batchCmd: IBatchCommand): void => {
  const affected = getSymbolsOnLayers(layerNames);
  const changedDefs = new Set(affected.map(({ def }) => def.getAttribute(SymbolAttr.def)));
  const parts = getInstanceGroups();
  const splitIds = new Set<string>();

  // On another canvas the definition keeps all its layers. Leaving a partial instance linked
  // would recreate the deleted layer the next time someone applied a symbol edit.
  for (const part of parts) {
    if (!changedDefs.has(part.getAttribute(SymbolAttr.ref)) && layerNames.includes(getPartLayerName(part) ?? '')) {
      splitIds.add(part.getAttribute(SymbolAttr.instance)!);
    }
  }

  for (const part of parts) {
    if (splitIds.has(part.getAttribute(SymbolAttr.instance)!) && !layerNames.includes(getPartLayerName(part) ?? '')) {
      batchCmd.addSubCommand(unlinkInstanceGroup(part));
    }
  }

  affected.forEach(({ def, emptied }) => {
    if (emptied) {
      getInstanceGroups(def.getAttribute(SymbolAttr.def)!).forEach((group) => removeElement(group, batchCmd));
      removeElement(def, batchCmd);

      return;
    }

    // with content taken out it is no longer the clipboard symbol a paste added it from (clipboard.ts)
    if (def.hasAttribute(SymbolAttr.origin)) {
      const origin = def.getAttribute(SymbolAttr.origin);

      def.removeAttribute(SymbolAttr.origin);
      batchCmd.addSubCommand(new history.ChangeElementCommand(def, { [SymbolAttr.origin]: origin }));
    }

    getDefLayerGroups(def)
      .filter((group) => layerNames.includes(group.getAttribute(SymbolAttr.defLayer)!))
      .forEach((group) => removeElement(group, batchCmd));
  });
};

/**
 * Joins the layer groups of a definition that now share a layer name, after a merge or a move put
 * their layers together, in their order; then rebuilds the instances, so that each has one part on
 * that layer (docs/prd/symbol.md S7).
 *
 * @returns the definitions that were joined and rebuilt
 */
export const normalizeSymbolLayers = async (
  defs: SVGSymbolElement[],
  batchCmd: IBatchCommand,
): Promise<SVGSymbolElement[]> => {
  const rebuilt: SVGSymbolElement[] = [];

  for (const def of defs) {
    const byName = new Map<string, SVGGElement[]>();

    getDefLayerGroups(def).forEach((group) => {
      const name = group.getAttribute(SymbolAttr.defLayer)!;

      byName.set(name, [...(byName.get(name) ?? []), group]);
    });

    const duplicated = Array.from(byName.values()).filter((groups) => groups.length > 1);

    if (!duplicated.length) continue;

    duplicated.forEach(([first, ...rest]) => {
      rest.forEach((group) => {
        Array.from(group.children).forEach((child) => {
          const { nextSibling, parentNode } = child;

          first.appendChild(child);
          batchCmd.addSubCommand(new history.MoveElementCommand(child, nextSibling, parentNode!));
        });
        removeElement(group, batchCmd);
      });
    });

    await rebuildInstances(def, batchCmd);
    rebuilt.push(def);
  }

  return rebuilt;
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
      message: sprintf(t.move_instance_confirm, escapeHtml(destLayer)),
      onClose: () => resolve('cancel'),
      primaryButtonIndex: 0,
    });
  });
};

/**
 * Moves the symbols of `instances` to `destLayer`: every layer group of their definitions is renamed
 * to it and joined into one, and every instance is rebuilt with one part on that layer
 */
export const rewriteSymbolLayer = async (
  instances: Element[],
  destLayer: string,
  batchCmd: IBatchCommand,
): Promise<void> => {
  const defIds = new Set(instances.filter(isSymbolInstance).map((elem) => elem.getAttribute(SymbolAttr.ref)!));
  const defs = getSymbolDefs().filter((def) => defIds.has(def.getAttribute(SymbolAttr.def)!));

  defs.forEach((def) => {
    getDefLayerGroups(def).forEach((group) => {
      const old = group.getAttribute(SymbolAttr.defLayer);

      if (old === destLayer) return;

      group.setAttribute(SymbolAttr.defLayer, destLayer);
      batchCmd.addSubCommand(new history.ChangeElementCommand(group, { [SymbolAttr.defLayer]: old }));
    });
  });

  // joins the groups of a definition on several layers; rebuilds the rest, whose layer changed
  const rebuilt = await normalizeSymbolLayers(defs, batchCmd);

  for (const def of defs.filter((item) => !rebuilt.includes(item))) {
    const parts = getInstanceGroups(def.getAttribute(SymbolAttr.def)!);

    if (parts.some((part) => getPartLayerName(part) !== destLayer)) await rebuildInstances(def, batchCmd);
  }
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
