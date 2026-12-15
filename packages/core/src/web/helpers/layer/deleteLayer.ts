import { CanvasElements } from '@core/app/constants/canvasElements';
import { BatchCommand } from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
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
  const stlObjects = collectStlObjects([layer.getGroup()]);
  const cmd = layerManager.removeLayerByName(layerName, opts);

  if (cmd && stlObjects.length) {
    syncStlObjectsWithDom(stlObjects);
    cmd.onAfter = () => syncStlObjectsWithDom(stlObjects);
  }

  return cmd;
};

export const deleteLayers = async (layerNames: string[]): Promise<void> => {
  if (blockedBySymbolEdit()) return;

  if (!(await confirmDeleteSymbolLayers(layerNames))) return;

  const batchCmd: IBatchCommand = new BatchCommand('Delete Layer(s)');

  selectionManager.clearSelection();
  removeSymbolsOnLayers(layerNames, batchCmd);

  for (let i = 0; i < layerNames.length; i += 1) {
    deleteLayerByName(layerNames[i], { parentCmd: batchCmd });
  }

  const layerCounts = document.querySelectorAll('g.layer').length;

  if (!layerCounts) {
    const newLayer = layerManager.createLayer(i18n.lang.beambox.right_panel.layer_panel.layer1, {
      parentCmd: batchCmd,
    })!;

    newLayer.setColor('#333333');
    initLayerConfig(newLayer.getGroup());
  }

  if (!batchCmd.isEmpty()) {
    undoManager.addCommandToHistory(batchCmd);
  }

  // Collapse selection to the current layer (covers the recreated default layer)
  layerManager.setSelectedLayers([]);
};

export const removeDefaultLayerIfEmpty = ({ parentCmd }: { parentCmd?: IBatchCommand } = {}): ICommand | null => {
  const defaultLayerName = i18n.lang.beambox.right_panel.layer_panel.layer1;
  const layer = layerManager.getLayerElementByName(defaultLayerName);
  const layerCount = layerManager.getNumLayers();

  // while a symbol is edited the canvas content is set aside, so the layer only looks empty; and a
  // symbol definition may have content on the layer without an instance on the canvas
  if (isSymbolEditing() || getSymbolDefsOnLayers([defaultLayerName]).length) return null;

  if (layer && layerCount > 1) {
    const childNodes = Array.from(layer.childNodes);
    const isEmpty = childNodes.every((node) => CanvasElements.defElems.includes((node as Element).tagName));

    if (isEmpty) {
      return deleteLayerByName(defaultLayerName, { parentCmd });
    }
  }

  return null;
};
