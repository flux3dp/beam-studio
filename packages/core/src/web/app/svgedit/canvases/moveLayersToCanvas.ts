/**
 * Layers → Move to canvas (docs/prd/multi-canvas.md, "Canvas actions and history"). Kept apart from
 * canvasManager so the Layers menu does not load the canvas pane's editing helpers.
 */
import { layerColorPalette } from '@core/app/constants/layerColorPalette';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import i18n from '@core/helpers/i18n';
import { createLayer } from '@core/helpers/layer/layer-helper';

import { CANVAS_ID_ATTR } from './constants';
import { setCommandCanvasNavigation } from './historyCanvas';

/**
 * Move whole layers of the active canvas to the top of another canvas's stack, keeping their
 * relative order, names, positions, IDs, parameters and locks, then show that canvas with the moved
 * layers selected. A canvas left without layers gets one empty layer in the same undo step; Undo
 * shows the source again, Redo the destination.
 */
export const moveLayersToCanvas = (layerNames: string[], targetCanvasId: string): boolean => {
  const { activeCanvasId: sourceId, canvases } = useCanvasesStore.getState();

  if (targetCanvasId === sourceId || !canvases.some(({ id }) => id === targetCanvasId)) return false;

  const groups = layerManager
    .getAllLayers()
    .filter((layer) => layerNames.includes(layer.getName()))
    .map((layer) => layer.getGroup());

  if (groups.length === 0) return false;

  const svgContent = groups[0].parentNode as Element;
  const targetTag = targetCanvasId === canvases[0].id ? null : targetCanvasId;
  const batchCmd = new history.BatchCommand('Move Layers to Canvas');

  selectionManager.clearSelection();
  groups.forEach((group) => {
    const { nextSibling, parentNode } = group;
    const previousTag = group.getAttribute(CANVAS_ID_ATTR);

    // the top of the destination's stack: the end of the document, in their bottom-to-top order
    svgContent.appendChild(group);
    batchCmd.addSubCommand(new history.MoveElementCommand(group, nextSibling, parentNode!));

    if (targetTag) group.setAttribute(CANVAS_ID_ATTR, targetTag);
    else group.removeAttribute(CANVAS_ID_ATTR);

    batchCmd.addSubCommand(new history.ChangeElementCommand(group, { [CANVAS_ID_ATTR]: previousTag }));
  });

  // the source keeps one layer to draw on
  if (groups.length === layerManager.getNumLayers()) {
    const base = i18n.lang.beambox.right_panel.layer_panel.layers.layer;
    let i = 1;

    while (layerManager.hasLayer(`${base} ${i}`)) i += 1;

    createLayer(`${base} ${i}`, { hexCode: layerColorPalette[0].hex, initConfig: true, parentCmd: batchCmd });
  }

  setCommandCanvasNavigation(batchCmd, sourceId, targetCanvasId);
  undoManager.addCommandToHistory(batchCmd);
  layerManager.resync(targetCanvasId);
  layerManager.setSelectedLayers(groups.map((group) => group.querySelector('title')?.textContent ?? ''));

  return true;
};

export default moveLayersToCanvas;
