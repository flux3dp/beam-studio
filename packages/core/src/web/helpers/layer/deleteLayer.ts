import { CanvasElements } from '@core/app/constants/canvasElements';
import { filterCanvasLayers } from '@core/app/svgedit/canvases/scope';
import { BatchCommand } from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { handleHistoryActionOptions } from '@core/app/svgedit/history/utils/handleHistoryActionOptions';
import type { Layer } from '@core/app/svgedit/layer/layer';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { releaseUseReferences } from '@core/app/svgedit/operations/releaseUseReferences';
import selectionManager from '@core/app/svgedit/selection';
import { collectStlObjects, syncStlObjectsWithDom } from '@core/app/svgedit/stl/sync';
import { blockedBySymbolEdit } from '@core/app/svgedit/symbolDef/editMode/gate';
import { isSymbolEditing } from '@core/app/svgedit/symbolDef/editMode/store';
import {
  confirmDeleteSymbolLayers,
  getSymbolDefsOnLayers,
  removeSymbolsOnLayers,
} from '@core/app/svgedit/symbolDef/layerOps';
import type { IBatchCommand, ICommand } from '@core/interfaces/IHistory';

import i18n from '../i18n';

import { canImportIntoLayer, hasInitialLayerSettings } from './importLayer';
import { initLayerConfig } from './layer-config-helper';

// TODO: add unittest

export const deleteLayerByName = (
  layerName: string,
  opts: { addToHistory?: boolean; parentCmd?: IBatchCommand } = {},
): ICommand | null => {
  const layer = layerManager.getLayerByName(layerName);

  if (!layer) return null;

  // The mesh is outside the SVG DOM, so removing the layer group cannot remove it by itself. Keep
  // the objects for undo, then mirror whether their projection rects are currently in the document.
  const group = layer.getGroup();
  const stlObjects = collectStlObjects([group]);
  const removal = group.querySelector('use') ? new BatchCommand('Delete Layer') : null;
  const cmd = layerManager.removeLayerByName(layerName, removal ? { parentCmd: removal } : opts);

  if (!cmd) return null;

  if (removal) {
    releaseUseReferences([group], removal);
    handleHistoryActionOptions(removal, opts);
  }

  if (stlObjects.length) {
    syncStlObjectsWithDom(stlObjects);
    cmd.onAfter = () => syncStlObjectsWithDom(stlObjects);
  }

  return removal ?? cmd;
};

export interface DeleteLayersResult {
  /** The single undo step that was added to the history, or null if nothing changed. */
  cmd: IBatchCommand | null;
  /** Names of the layers that were actually deleted, in the given order. */
  deletedNames: string[];
}

export const deleteLayers = async (layerNames: string[]): Promise<DeleteLayersResult> => {
  if (blockedBySymbolEdit() || !(await confirmDeleteSymbolLayers(layerNames))) {
    return { cmd: null, deletedNames: [] };
  }

  const batchCmd: IBatchCommand = new BatchCommand('Delete Layer(s)');
  const deletedNames: string[] = [];

  selectionManager.clearSelection();
  removeSymbolsOnLayers(layerNames, batchCmd);

  for (let i = 0; i < layerNames.length; i += 1) {
    if (deleteLayerByName(layerNames[i], { parentCmd: batchCmd })) deletedNames.push(layerNames[i]);
  }

  // a canvas never ends up without a layer: count the active canvas's layers
  const layerCounts = filterCanvasLayers(document.querySelectorAll('g.layer')).length;

  if (!layerCounts) {
    const newLayer = layerManager.createLayer(i18n.lang.beambox.right_panel.layer_panel.layer1, {
      parentCmd: batchCmd,
    })!;

    newLayer.setColor('#333333');
    initLayerConfig(newLayer.getGroup());
  }

  const isAdded = !batchCmd.isEmpty();

  if (isAdded) {
    undoManager.addCommandToHistory(batchCmd);
  }

  // Collapse selection to the current layer (covers the recreated default layer)
  layerManager.setSelectedLayers([]);

  return { cmd: isAdded ? batchCmd : null, deletedNames };
};

// A symbol can use a layer with no artwork currently on the canvas. Such a
// layer must keep its settings both when reusing it and when cleaning up.
export const isUnusedImportLayer = (layer: Layer): boolean => {
  const group = layer.getGroup();
  const definitions: ReadonlyArray<string> = CanvasElements.defElems;

  return (
    canImportIntoLayer(group) &&
    Array.from(group.childNodes).every((node) => definitions.includes((node as Element).tagName)) &&
    hasInitialLayerSettings(group) &&
    !isSymbolEditing() &&
    !getSymbolDefsOnLayers([layer.getName()]).length
  );
};

export const removeDefaultLayerIfEmpty = ({ parentCmd }: { parentCmd?: IBatchCommand } = {}): ICommand | null => {
  // the canvas being edited's "Layer 1", as a new document or a new canvas starts with
  const defaultLayer = layerManager.getLayerByDisplayName(i18n.lang.beambox.right_panel.layer_panel.layer1);

  if (defaultLayer && layerManager.getNumLayers() > 1 && isUnusedImportLayer(defaultLayer)) {
    return deleteLayerByName(defaultLayer.getName(), { parentCmd });
  }

  return null;
};
