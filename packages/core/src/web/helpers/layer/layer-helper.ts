import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import alertConstants from '@core/app/constants/alert-constants';
import { CanvasElements } from '@core/app/constants/canvasElements';
import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { printingModules } from '@core/app/constants/layer-module/layer-modules';
import { getLayerColorBarLabels } from '@core/app/lang/layerColorBarLabels';
import type { StlObject } from '@core/app/stores/stlStore';
import { installBitmaps, snapshotBitmaps } from '@core/app/svgedit/bitmapInstances/copy';
import { filterCanvasLayers } from '@core/app/svgedit/canvases/scope';
import { remapGroupIds } from '@core/app/svgedit/group/crossLayerGroup';
import history from '@core/app/svgedit/history/history';
import HistoryCommandFactory from '@core/app/svgedit/history/HistoryCommandFactory';
import undoManager from '@core/app/svgedit/history/undoManager';
import { handleHistoryActionOptions } from '@core/app/svgedit/history/utils/handleHistoryActionOptions';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import { handlePastedRef } from '@core/app/svgedit/operations/clipboard';
import selectionManager from '@core/app/svgedit/selection';
import { createClonedStlObjects, syncStlObjectsWithDom } from '@core/app/svgedit/stl/sync';
import { instanceSelector } from '@core/app/svgedit/symbolDef/constants';
import { blockedBySymbolEdit } from '@core/app/svgedit/symbolDef/editMode/gate';
import {
  getSymbolDefsOnLayers,
  normalizeSymbolLayers,
  preparePlacedSymbolsForMerge,
  renameSymbolLayers,
} from '@core/app/svgedit/symbolDef/layerOps';
import { unlinkInstanceGroup } from '@core/app/svgedit/symbolDef/unlinkSymbol';
import updateLayerColor from '@core/helpers/color/updateLayerColor';
import updateLayerColorFilter from '@core/helpers/color/updateLayerColorFilter';
import { escapeHtml } from '@core/helpers/device-error-handler';
import getCopyName from '@core/helpers/getCopyName';
import i18n from '@core/helpers/i18n';
import { CopiedReferences } from '@core/helpers/layer/copiedReferences';
import { cloneLayerConfig, getData, initLayerConfig } from '@core/helpers/layer/layer-config-helper';
import { moveSelectedToLayer } from '@core/helpers/layer/moveToLayer';
import { getModulesTranslations } from '@core/helpers/layer-module/layer-module-helper';
import randomColor from '@core/helpers/randomColor';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { HistoryActionOptions, IBatchCommand, ICommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { deleteLayerByName } from './deleteLayer';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

export function getObjectLayer(elem: SVGElement): null | { elem: SVGGElement; title: string } {
  const layer = elem.closest('g.layer');

  if (layer) {
    const title = layer.querySelector<SVGTitleElement>(':scope > title');

    if (title) {
      // textContent, not innerHTML: names containing '&' (e.g. 'Print & Cut')
      // would be html-escaped and no longer match the layerManager name map
      return { elem: layer as SVGGElement, title: title.textContent ?? '' };
    }
  }

  // When multi selecting, elements does not belong to any layer
  // So get layer from data original layer
  const origLayerName = elem.getAttribute('data-original-layer');

  if (origLayerName) {
    const origLayer = layerManager.getLayerElementByName(origLayerName);

    if (origLayer) return { elem: origLayer, title: origLayerName };
  }

  return null;
}

export const getAllLayers = (): SVGGElement[] => {
  return layerManager.getAllLayers().map((layer) => layer.getGroup());
};

export const getLayerPosition = (layerName: string): number => {
  const allLayers = layerManager.getAllLayerNames();

  return allLayers.indexOf(layerName);
};

export const sortLayerNamesByPosition = (layerNames: string[]): string[] => {
  return layerManager.getAllLayerNames().filter((name) => layerNames.includes(name));
};

export const getLayerName = (layer: Element): string => {
  const title = layer.querySelector<SVGTitleElement>(':scope > title');

  if (title) {
    return title.textContent;
  }

  return '';
};

// TODO: add unittest
export const createLayer = (
  name: string,
  opts: HistoryActionOptions & {
    /** start from this layer's parameters instead of the defaults; the new layer keeps its own colour */
    configFrom?: Element;
    hexCode?: string;
    initConfig?: boolean;
    isFullColor?: boolean;
  } = {},
): { layer: SVGGElement; name: string } => {
  const { configFrom, hexCode, initConfig, isFullColor = false, ...historyOptions } = opts;
  const batchCmd = new history.BatchCommand('Create Layer');
  const newLayer = layerManager.createLayer(name, { parentCmd: batchCmd })!;
  const layerElement = newLayer.getGroup();
  const finalName = newLayer.getName();

  // the colour is set below, so the one cloneLayerConfig copies along does not stay
  if (configFrom) cloneLayerConfig(finalName, configFrom);
  else if (initConfig) initLayerConfig(layerElement);

  if (name && /^#([0-9a-f]{3}){1,2}$/i.test(name)) {
    newLayer.setColor(name);
  } else if (hexCode) {
    newLayer.setColor(hexCode);
  } else {
    newLayer.setColor(randomColor.getColor());
  }

  if (isFullColor) newLayer.setFullColor(true);

  handleHistoryActionOptions(batchCmd, historyOptions);
  updateLayerColorFilter(layerElement);
  selectionManager.clearSelection();

  return { layer: layerElement, name: finalName };
};

export const cloneLayer = (
  layerName: string,
  {
    configOnly = false,
    copiedReferences,
    isSub = false,
    name: clonedLayerName,
    parentCmd,
    source,
  }: {
    configOnly?: boolean; // if true, only clone layer config
    copiedReferences?: CopiedReferences;
    isSub?: boolean; // if true, do not add command to history
    name?: string; // if provided, use this name instead of auto generated name ("<name> copy", see getCopyName)
    parentCmd?: IBatchCommand;
    /** the layer group to copy when it is not on the active canvas (Duplicate canvas) */
    source?: SVGGElement;
  },
): null | { cmd: ICommand; elem: SVGGElement; name: string } => {
  const layer = source ?? layerManager.getLayerElementByName(layerName);

  if (!layer) return null;

  const drawing = svgCanvas.getCurrentDrawing();
  const color = layer.getAttribute('data-color') || '#333';
  // names here are display names, free on the active canvas (the copy's canvas)
  // Duplicate Layer: the localized "<name> copy", "<name> copy 2"…
  const isTaken = (name: string) => layerManager.isLayerNameTaken(name);
  let newName = clonedLayerName || getCopyName(toDisplayLayerName(layerName), isTaken);
  let j = 0;

  // a name given by the caller (the split CMYK layers, Duplicate Canvas) is numbered on its own
  while (isTaken(newName)) {
    j += 1;
    newName = `${clonedLayerName} ${j}`;
  }

  const batchCmd = HistoryCommandFactory.createBatchCommand('Clone Layer');
  const newLayer = layerManager.createLayer(newName, { parentCmd: batchCmd })!;
  const newLayerElem = newLayer.getGroup();

  // the key of the copy, which differs from its display name off the first canvas
  newName = newLayer.getName();

  const clonedStlObjects: StlObject[] = [];

  newLayer.setColor(color);

  if (!configOnly) {
    const children = Array.from(layer.children);

    for (let i = 0; i < children.length; i += 1) {
      const child = children[i] as Element;

      if (child.tagName !== 'title') {
        const refs: Record<string, Element> = {};
        const copiedElem = drawing.copyElem(snapshotBitmaps(child, refs));

        copiedReferences?.collect(child, copiedElem);
        installBitmaps(copiedElem, batchCmd, (id) => refs[id]);

        newLayerElem.appendChild(copiedElem);
        clonedStlObjects.push(...createClonedStlObjects(child, copiedElem));
      }
    }
    // Ungroup must keep the artwork on the copy, even for nested groups.
    newLayerElem
      .querySelectorAll('[data-original-layer]')
      .forEach((child) => child.removeAttribute('data-original-layer'));
    // the copies sit on another layer than their definition and would share instance ids with the
    // originals, so they become plain groups; the new layer's insertion records them as they end up
    newLayerElem.querySelectorAll<SVGGElement>(instanceSelector).forEach((group) => unlinkInstanceGroup(group));
    handlePastedRef(newLayerElem, { parentCmd: batchCmd });
  }

  cloneLayerConfig(newName, layer);

  if (clonedStlObjects.length) {
    syncStlObjectsWithDom(clonedStlObjects);
    batchCmd.onAfter = () => syncStlObjectsWithDom(clonedStlObjects);
  }

  if (parentCmd) {
    parentCmd.addSubCommand(batchCmd);
  } else if (!isSub) {
    undoManager.addCommandToHistory(batchCmd);
    layerManager.identifyLayers();
    selectionManager.clearSelection();
  }

  return { cmd: batchCmd, elem: newLayerElem, name: newName };
};

export const cloneLayers = (layerNames: string[]): string[] => {
  layerNames = sortLayerNamesByPosition(layerNames);

  const clonedLayerNames: string[] = [];
  const copies: Element[] = [];
  const batchCmd = new history.BatchCommand('Clone Layer(s)');
  const copiedReferences = new CopiedReferences();

  selectionManager.clearSelection();

  for (let i = 0; i < layerNames.length; i += 1) {
    const res = cloneLayer(layerNames[i], { copiedReferences, isSub: true, parentCmd: batchCmd });

    if (res) {
      const { elem, name } = res;

      clonedLayerNames.push(name);
      copies.push(...elem.children);
    }
  }

  // In one call for all the layers: the copies of a cross-layer group form a group of their own,
  // apart from the originals. A group with one copy left (its other layers were not cloned) is none.
  copiedReferences.resolve();
  remapGroupIds(copies);

  if (!batchCmd.isEmpty()) {
    undoManager.addCommandToHistory(batchCmd);
  }

  layerManager.identifyLayers();

  return clonedLayerNames;
};

export const setLayerLock = (
  layerName: string,
  isLocked: boolean,
  opts: { parentCmd?: IBatchCommand } = {},
): ICommand | null => {
  const { parentCmd } = opts;
  const layer = layerManager.getLayerElementByName(layerName);

  if (!layer) return null;

  const origValue = layer.getAttribute('data-lock') === 'true';

  if (isLocked) {
    layer.setAttribute('data-lock', 'true');
  } else {
    layer.removeAttribute('data-lock');
  }

  const cmd = new history.ChangeElementCommand(layer, {
    'data-lock': origValue ? 'true' : undefined,
  });

  if (parentCmd) {
    parentCmd.addSubCommand(cmd);
  } else {
    undoManager.addCommandToHistory(cmd);
  }

  return cmd;
};

export const setLayersLock = (layerNames: string[], isLocked: boolean): IBatchCommand => {
  const batchCmd = HistoryCommandFactory.createBatchCommand('Set Layer(s) Lock');

  for (let i = 0; i < layerNames.length; i += 1) {
    setLayerLock(layerNames[i], isLocked, { parentCmd: batchCmd });
  }

  if (!batchCmd.isEmpty()) {
    undoManager.addCommandToHistory(batchCmd);
  }

  return batchCmd;
};

export const showUnavailableLayer = (name: string) => {
  alertCaller.popUp({
    message: sprintf(getLayerColorBarLabels(i18n.lang).layer_unavailable, escapeHtml(toDisplayLayerName(name))),
  });
};

export const showMergeAlert = async (baseLayerName: string, layerNames: string[]): Promise<boolean> => {
  const base = layerManager.getLayerElementByName(baseLayerName);

  if (!base) return false;

  if (base.getAttribute('data-lock') === 'true' || base.getAttribute('display') === 'none') {
    showUnavailableLayer(baseLayerName);

    return false;
  }

  const targetModule = getData(base, 'module') as LayerModuleType;
  const isPrinting = printingModules.has(targetModule);
  const shouldShowAlert = layerNames.some((layerName) => {
    const module = getData(layerManager.getLayerElementByName(layerName)!, 'module')!;

    return printingModules.has(module) !== isPrinting;
  });

  if (shouldShowAlert) {
    const t = i18n.lang.beambox.right_panel.layer_panel.notification;
    const module = getModulesTranslations()[targetModule];

    return new Promise<boolean>((resolve) => {
      alertCaller.popUp({
        buttonType: alertConstants.CONFIRM_CANCEL,
        // the caption is rendered as text, the message as HTML: the layer name is the user's own text
        caption: sprintf(t.mergeIntoLayerTitle, { layer: toDisplayLayerName(baseLayerName) }),
        id: 'merge-layers',
        message: sprintf(t.mergeIntoLayerMsg, { layer: escapeHtml(toDisplayLayerName(baseLayerName)), module }),
        messageIcon: 'notice',
        onCancel: () => resolve(false),
        onConfirm: () => resolve(true),
      });
    });
  }

  return true;
};

const mergeLayer = (
  baseLayerName: string,
  layersToBeMerged: string[],
  shouldInsertBefore: boolean,
): IBatchCommand | null => {
  const baseLayer = layerManager.getLayerElementByName(baseLayerName);

  if (!baseLayer) {
    return null;
  }

  const firstChildOfBase = Array.from(baseLayer.childNodes).find(
    (node) => !CanvasElements.defElems.includes((node as Element).tagName),
  );
  const batchCmd: IBatchCommand = new history.BatchCommand(`Merge into ${baseLayer}`);

  for (let i = 0; i < layersToBeMerged.length; i += 1) {
    const layer = layerManager.getLayerElementByName(layersToBeMerged[i]);

    if (layer) {
      const { childNodes } = layer;

      for (let j = 0; j < childNodes.length; j += 1) {
        const child = childNodes[j];

        if (!CanvasElements.defElems.includes(child.nodeName)) {
          const { nextSibling } = child;

          if (shouldInsertBefore && firstChildOfBase) {
            baseLayer.insertBefore(child, firstChildOfBase);
          } else {
            baseLayer.appendChild(child);
          }

          const cmd = new history.MoveElementCommand(child, nextSibling, layer);

          batchCmd.addSubCommand(cmd);
          j -= 1;
        }
      }
    }

    deleteLayerByName(layersToBeMerged[i], { parentCmd: batchCmd });
  }
  updateLayerColor(baseLayer as SVGGElement);

  return batchCmd;
};

export const mergeLayers = async (layerNames: string[], baseLayerName?: string): Promise<null | string> => {
  if (blockedBySymbolEdit()) return null;

  selectionManager.clearSelection();

  const batchCmd = new history.BatchCommand('Merge Layer(s)');

  layerNames = sortLayerNamesByPosition(layerNames);

  const mergeBase = baseLayerName || layerNames[0];
  const baseLayerIndex = layerNames.findIndex((layerName) => layerName === mergeBase);
  const res = await showMergeAlert(mergeBase, layerNames);

  if (!res) {
    return null;
  }

  const removed = layerNames.filter((name) => name !== mergeBase);

  if (!(await preparePlacedSymbolsForMerge(removed, batchCmd))) return null;

  // symbols on the merged layers now belong to the base layer (docs/prd/symbol.md S7)
  const symbolDefs = getSymbolDefsOnLayers(layerNames);
  const symbolCmd = renameSymbolLayers(layerNames, mergeBase);

  if (symbolCmd) batchCmd.addSubCommand(symbolCmd);

  let cmd = mergeLayer(mergeBase, layerNames.slice(0, baseLayerIndex), true);

  if (cmd && !cmd.isEmpty()) {
    batchCmd.addSubCommand(cmd);
  }

  cmd = mergeLayer(mergeBase, layerNames.slice(baseLayerIndex + 1), false);

  if (cmd && !cmd.isEmpty()) {
    batchCmd.addSubCommand(cmd);
  }

  // a symbol on two of the merged layers now has two groups, and its instances two parts, there
  await normalizeSymbolLayers(symbolDefs, batchCmd);

  if (!batchCmd.isEmpty()) {
    undoManager.addCommandToHistory(batchCmd);
  }

  layerManager.identifyLayers();

  return mergeBase;
};

// pos  : 0 - 1 - 2 - 3 - 4 - 5 - 6
// array: | 0 | 1 | 2 | 3 | 4 | 5 |
// use insertBefore node[pos], so moving from i to pos i or i+1 means nothing.
export const moveLayerToPosition = (layerName: string, newPosition: number): { cmd?: ICommand; success: boolean } => {
  // positions count the active canvas's layers, the ones the Layers list shows
  const allLayers = filterCanvasLayers(document.querySelectorAll('g.layer'));
  let layer: Element | null = null;
  let currentPosition = -1;

  for (let i = 0; i < allLayers.length; i += 1) {
    const title = allLayers[i].querySelector<SVGTitleElement>(':scope > title');

    if (title && title.textContent === layerName) {
      currentPosition = i;
      layer = allLayers[i];
      break;
    }
  }

  if (!layer) {
    // console.error('Layer not exist');
    return { success: false };
  }

  if (newPosition < 0 || newPosition > allLayers.length) {
    // console.error('Position out of range');
    return { success: false };
  }

  if (newPosition === currentPosition || newPosition === currentPosition + 1) {
    return { cmd: undefined, success: true };
  }

  const anchorLayer = allLayers[newPosition]; // undefined if newPosition === allLayers.length
  const { nextSibling } = layer;
  const parent = layer.parentNode!;

  if (anchorLayer) {
    parent.insertBefore(layer, anchorLayer);
  } else {
    parent.appendChild(layer);
  }

  return { cmd: new history.MoveElementCommand(layer, nextSibling, parent), success: true };
};

const insertLayerBefore = (layerName: string, anchorLayerName: string) => {
  const layer = layerManager.getLayerElementByName(layerName);
  const anchorLayer = layerManager.getLayerElementByName(anchorLayerName);

  if (layer && anchorLayer) {
    const { nextSibling } = layer;
    const parent = layer.parentNode!;

    parent.insertBefore(layer, anchorLayer);

    const cmd = new history.MoveElementCommand(layer, nextSibling, parent);

    return { cmd, success: true };
  }

  return { success: false };
};

export const moveLayersToPosition = (layerNames: string[], newPosition: number): void => {
  if (blockedBySymbolEdit()) return;

  const batchCmd = new history.BatchCommand('Move Layer(s)');

  layerNames = sortLayerNamesByPosition(layerNames);

  let lastLayerName = null;

  for (let i = layerNames.length - 1; i >= 0; i -= 1) {
    let res = null;

    if (!lastLayerName) {
      res = moveLayerToPosition(layerNames[i], newPosition);
    } else {
      res = insertLayerBefore(layerNames[i], lastLayerName);
    }

    if (res.success) {
      if (res.cmd) {
        batchCmd.addSubCommand(res.cmd);
      }

      lastLayerName = layerNames[i];
    }
  }

  if (!batchCmd.isEmpty()) {
    // resync preserves the current layer and selection across the reorder
    layerManager.resync();
    undoManager.addCommandToHistory(batchCmd);
  }
};

export const highlightLayer = (layerName?: string): void => {
  const allLayerNames = layerManager.getAllLayerNames();

  if (layerName) {
    allLayerNames.forEach((name) => {
      if (name !== layerName) layerManager.setLayerOpacity(name, 0.5);
    });
  } else {
    allLayerNames.forEach((name) => {
      layerManager.setLayerOpacity(name, 1.0);
    });
  }
};

export const getLayerByName = (layerName: string): null | SVGGElement => {
  return layerManager.getLayerElementByName(layerName);
};

/** Layers the selected elements currently belong to; temp-group members report their original layer. */
export const getSelectionSourceLayers = (): SVGGElement[] => {
  const layers = new Set<SVGGElement>();

  selectionManager.getSelectedElements().forEach((elem) => {
    if (!elem) return;

    const members =
      elem.getAttribute('data-tempgroup') === 'true' ? (Array.from(elem.children) as SVGElement[]) : [elem];

    members.forEach((member) => {
      const layer = getObjectLayer(member)?.elem;

      if (layer) layers.add(layer);
    });
  });

  return [...layers];
};

/**
 * Ask once before artwork from `sourceLayers` crosses between a printing and a non-printing layer on
 * its way to `destLayer`: the directional printing-conversion dialog, then `onConfirm` if accepted.
 * When nothing crosses, `onConfirm` runs right away.
 */
export const confirmPrintingBoundary = (
  sourceLayers: SVGGElement[],
  destLayer: string,
  onConfirm: () => void,
): void => {
  const isPrinting = (layer: SVGGElement) => printingModules.has(getData(layer, 'module')!);
  const isDestPrintingLayer = printingModules.has(getData(getLayerByName(destLayer)!, 'module')!);
  const crossingLayers = sourceLayers.filter((layer) => isPrinting(layer) !== isDestPrintingLayer);

  if (crossingLayers.length === 0) {
    onConfirm();

    return;
  }

  // crossing sources are printing when the destination is not, and the other way round
  const moveOutFromFullColorLayer = !isDestPrintingLayer;
  const t = i18n.lang.beambox.right_panel.layer_panel.notification;

  alertCaller.popUp({
    buttonType: alertConstants.CONFIRM_CANCEL,
    caption: moveOutFromFullColorLayer
      ? sprintf(t.moveElemFromPrintingLayerTitle, toDisplayLayerName(destLayer))
      : sprintf(t.moveElemToPrintingLayerTitle, toDisplayLayerName(destLayer)),
    id: 'move layer',
    message: moveOutFromFullColorLayer
      ? sprintf(t.moveElemFromPrintingLayerMsg, toDisplayLayerName(destLayer))
      : sprintf(t.moveElemToPrintingLayerMsg, toDisplayLayerName(destLayer)),
    messageIcon: 'notice',
    onConfirm,
  });
};

/**
 * Moves the selection to `destLayer` without asking, except when an element would cross between a printing
 * and a non-printing layer: then the directional printing-conversion dialog asks once for the whole move.
 */
export const moveToOtherLayer = (destLayer: string, callback: () => void): void => {
  const destination = layerManager.getLayerElementByName(destLayer);

  if (!destination) return;

  if (destination.getAttribute('data-lock') === 'true' || destination.getAttribute('display') === 'none') {
    showUnavailableLayer(destLayer);

    return;
  }

  const moveToLayer = async () => {
    if (!(await moveSelectedToLayer(destLayer))) return;

    layerManager.setSelectedLayers([destLayer]);
    callback?.();
  };

  confirmPrintingBoundary(getSelectionSourceLayers(), destLayer, moveToLayer);
};
