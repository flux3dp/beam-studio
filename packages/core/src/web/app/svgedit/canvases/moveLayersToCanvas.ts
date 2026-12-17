import alertCaller from '@core/app/actions/alert-caller';
/**
 * Layers → Move to canvas (docs/prd/multi-canvas.md, "Canvas actions and history"). Kept apart from
 * canvasManager so the Layers menu does not load the canvas pane's editing helpers.
 */
import { layerColorPalette } from '@core/app/constants/layerColorPalette';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import {
  LAYER_VERBAL_NAME_ATTR,
  ORIGINAL_LAYER_ATTR,
  remapOriginalLayers,
  toDisplayLayerName,
  writeLayerGroupNames,
} from '@core/app/svgedit/layer/layerNames';
import selectionManager from '@core/app/svgedit/selection';
import { SymbolAttr } from '@core/app/svgedit/symbolDef/constants';
import { getInstanceGroups } from '@core/app/svgedit/symbolDef/getters';
import { renameSymbolLayers } from '@core/app/svgedit/symbolDef/layerOps';
import i18n from '@core/helpers/i18n';
import { createLayer } from '@core/helpers/layer/layer-helper';

import { isCanvasSwitchLocked } from './canvasLock';
import { CANVAS_ID_ATTR } from './constants';
import { finishCanvasPath } from './finishCanvasPath';
import { setCommandCanvasNavigation } from './historyCanvas';

/**
 * Move whole layers of the active canvas to the top of another canvas's stack, keeping their
 * relative order, display names, positions, IDs, parameters and locks, then show that canvas with the
 * moved layers selected. A layer takes the destination's logical name; a display name the destination
 * already uses is numbered ("Layer 1 1"), as a duplicate on load is. A canvas left without layers gets
 * one empty layer in the same undo step; Undo shows the source again, Redo the destination.
 */
export const moveLayersToCanvas = (layerNames: string[], targetCanvasId: string): boolean => {
  const { activeCanvasId: sourceId, canvases } = useCanvasesStore.getState();

  if (isCanvasSwitchLocked()) return false;

  if (targetCanvasId === sourceId || !canvases.some(({ id }) => id === targetCanvasId)) return false;

  const groups = layerManager
    .getAllLayers()
    .filter((layer) => layerNames.includes(layer.getName()))
    .map((layer) => layer.getGroup());

  if (groups.length === 0) return false;

  const svgContent = groups[0].parentNode as Element;
  const targetTag = targetCanvasId === canvases[0].id ? null : targetCanvasId;
  const batchCmd = new history.BatchCommand('Move Layers to Canvas');
  const takenNames = layerManager.getCanvasDisplayNames(targetCanvasId);
  const newKeys = new Map<string, string>();

  finishCanvasPath();
  selectionManager.clearSelection();

  // A linked instance can have several parts, but they must stay on the same canvas.
  const moving = new Set<Element>(groups);
  const parts = getInstanceGroups();
  const moves = (part: Element) => moving.has(part.closest('g.layer')!);
  const movingIds = new Set(parts.filter(moves).map((part) => part.getAttribute(SymbolAttr.instance)));

  if (parts.some((part) => movingIds.has(part.getAttribute(SymbolAttr.instance)) && !moves(part))) {
    alertCaller.popUp({ message: i18n.lang.symbol.canvas_split });

    return false;
  }

  groups.forEach((group) => {
    const { nextSibling, parentNode } = group;
    const previousTag = group.getAttribute(CANVAS_ID_ATTR);

    // the top of the destination's stack: the end of the document, in their bottom-to-top order
    svgContent.appendChild(group);
    batchCmd.addSubCommand(new history.MoveElementCommand(group, nextSibling, parentNode!));

    if (targetTag) group.setAttribute(CANVAS_ID_ATTR, targetTag);
    else group.removeAttribute(CANVAS_ID_ATTR);

    const title = group.querySelector<SVGTitleElement>(':scope > title')!;
    const previousTitle = title.textContent;
    const previousVerbalName = group.getAttribute(LAYER_VERBAL_NAME_ATTR);
    const displayName = toDisplayLayerName(previousTitle ?? '');
    let finalName = displayName;

    for (let i = 1; takenNames.includes(finalName); i += 1) finalName = `${displayName} ${i}`;

    takenNames.push(finalName);
    newKeys.set(previousTitle ?? '', writeLayerGroupNames(group, finalName, targetCanvasId));
    batchCmd.addSubCommand(
      new history.ChangeElementCommand(group, {
        [CANVAS_ID_ATTR]: previousTag,
        [LAYER_VERBAL_NAME_ATTR]: previousVerbalName,
      }),
    );
    batchCmd.addSubCommand(new history.ChangeElementCommand(title, { '#text': previousTitle }));
  });

  // Definitions refer to the layer by its logical key. A name collision can also change its
  // display name, so rebuilding an instance must not target the pre-existing layer.
  newKeys.forEach((newKey, oldKey) => {
    const rename = renameSymbolLayers([oldKey], newKey);

    if (rename) batchCmd.addSubCommand(rename);
  });

  // grouped artwork remembers the layers its members came from, by their old names
  remapOriginalLayers(svgContent, (oldKey) => newKeys.get(oldKey)).forEach(({ element, oldValue }) => {
    batchCmd.addSubCommand(new history.ChangeElementCommand(element, { [ORIGINAL_LAYER_ATTR]: oldValue }));
  });

  // the source keeps one layer to draw on
  if (groups.length === layerManager.getNumLayers()) {
    const base = i18n.lang.beambox.right_panel.layer_panel.layers.layer;
    const sourceNames = layerManager.getCanvasDisplayNames(sourceId);
    let i = 1;

    while (sourceNames.includes(`${base} ${i}`)) i += 1;

    createLayer(`${base} ${i}`, { hexCode: layerColorPalette[0].hex, initConfig: true, parentCmd: batchCmd });
  }

  // Undo and Redo select the moved layers again, wherever they are then
  setCommandCanvasNavigation(batchCmd, sourceId, targetCanvasId, groups);
  undoManager.addCommandToHistory(batchCmd);
  layerManager.resync(targetCanvasId);
  layerManager.selectLayerGroups(groups);

  return true;
};

export default moveLayersToCanvas;
