import autoAlign from '@core/app/svgedit/autoAlign';
import { canSwitchCanvas, prepareCanvasChange } from '@core/app/svgedit/canvases/canvasManager';
import { getCommandLayerGroups, getRedoCanvas, getUndoCanvas } from '@core/app/svgedit/canvases/historyCanvas';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { usePenHistory } from '@core/app/svgedit/path/penHistory';
import { cancelWarp } from '@core/app/svgedit/warp/draft';
import shortcuts, { isFocusingOnInputs } from '@core/helpers/shortcuts';

import undoManager from '../undoManager';

interface Options {
  checkFocus?: boolean;
  checkShortCutsScope?: boolean;
}

/** After a step that moved layers between canvases, select those layers again (`historyCanvas.ts`) */
const selectStepLayers = (command: null | object | undefined): void => {
  const groups = getCommandLayerGroups(command);

  if (groups) layerManager.selectLayerGroups(groups);
};

export const undo = ({ checkFocus = true, checkShortCutsScope = true }: Options = {}): void => {
  if (cancelWarp()) return;

  if (checkShortCutsScope && !shortcuts.isInBaseScope()) return;

  if (checkFocus && isFocusingOnInputs({ includeSliders: false })) {
    try {
      document.execCommand('undo');
    } catch (error) {
      // execCommand may throw error in some browsers, just catch it to avoid breaking undo function
      console.warn('execCommand undo failed', error);
    }

    return;
  }

  const { draft } = usePenHistory.getState();

  if (draft) return draft.undo();

  // a step made on another canvas shows that canvas, so the user sees what was undone
  const command = undoManager.getNextUndoCommand();
  const canvasId = getUndoCanvas(command);
  const showsOtherCanvas = Boolean(canvasId && canvasId !== layerManager.getActiveCanvasId());

  // never behind an output that holds its canvas (Path Preview, a frame, a job being prepared)
  if (showsOtherCanvas && !canSwitchCanvas()) return;

  if (showsOtherCanvas) prepareCanvasChange({ replayingHistory: true });

  const res = undoManager.undo();

  if (res) {
    layerManager.resync(canvasId);
    selectStepLayers(command);
    currentFileManager.setHasUnsavedChanges(true);

    if (showsOtherCanvas) autoAlign.collectAlignPoints();
  }
};

export const redo = ({ checkFocus = true, checkShortCutsScope = true }: Options = {}): void => {
  if (cancelWarp()) return;

  if (checkShortCutsScope && !shortcuts.isInBaseScope()) return;

  if (checkFocus && isFocusingOnInputs({ includeSliders: false })) {
    try {
      document.execCommand('redo');
    } catch (error) {
      // execCommand may throw error in some browsers, just catch it to avoid breaking redo function
      console.warn('execCommand redo failed', error);
    }

    return;
  }

  const { draft } = usePenHistory.getState();

  if (draft) return draft.redo();

  const command = undoManager.getNextRedoCommand();
  const canvasId = getRedoCanvas(command);
  const showsOtherCanvas = Boolean(canvasId && canvasId !== layerManager.getActiveCanvasId());

  if (showsOtherCanvas && !canSwitchCanvas()) return;

  if (showsOtherCanvas) prepareCanvasChange({ replayingHistory: true });

  const res = undoManager.redo();

  if (res) {
    layerManager.resync(canvasId);
    selectStepLayers(command);
    currentFileManager.setHasUnsavedChanges(true);

    if (showsOtherCanvas) autoAlign.collectAlignPoints();
  }
};

export default {
  redo,
  undo,
};
