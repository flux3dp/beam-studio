import autoAlign from '@core/app/svgedit/autoAlign';
import { canSwitchCanvas, prepareCanvasChange } from '@core/app/svgedit/canvases/canvasManager';
import { getRedoCanvas, getUndoCanvas } from '@core/app/svgedit/canvases/historyCanvas';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import shortcuts, { isFocusingOnInputs } from '@core/helpers/shortcuts';

import undoManager from '../undoManager';

interface Options {
  checkFocus?: boolean;
  checkShortCutsScope?: boolean;
}

export const undo = ({ checkFocus = true, checkShortCutsScope = true }: Options = {}): void => {
  if (checkShortCutsScope && !shortcuts.isInBaseScope()) return;

  if (checkFocus && isFocusingOnInputs()) {
    try {
      document.execCommand('undo');
    } catch (error) {
      // execCommand may throw error in some browsers, just catch it to avoid breaking undo function
      console.warn('execCommand undo failed', error);
    }

    return;
  }

  // a step made on another canvas shows that canvas, so the user sees what was undone
  const canvasId = getUndoCanvas(undoManager.getNextUndoCommand());
  const showsOtherCanvas = Boolean(canvasId && canvasId !== layerManager.getActiveCanvasId());

  // never behind an output that holds its canvas (Path Preview, a frame, a job being prepared)
  if (showsOtherCanvas && !canSwitchCanvas()) return;

  if (showsOtherCanvas) prepareCanvasChange();

  const res = undoManager.undo();

  if (res) {
    layerManager.resync(canvasId);
    currentFileManager.setHasUnsavedChanges(true);

    if (showsOtherCanvas) autoAlign.collectAlignPoints();
  }
};

export const redo = ({ checkFocus = true, checkShortCutsScope = true }: Options = {}): void => {
  if (checkShortCutsScope && !shortcuts.isInBaseScope()) return;

  if (checkFocus && isFocusingOnInputs()) {
    try {
      document.execCommand('redo');
    } catch (error) {
      // execCommand may throw error in some browsers, just catch it to avoid breaking redo function
      console.warn('execCommand redo failed', error);
    }

    return;
  }

  const canvasId = getRedoCanvas(undoManager.getNextRedoCommand());
  const showsOtherCanvas = Boolean(canvasId && canvasId !== layerManager.getActiveCanvasId());

  if (showsOtherCanvas && !canSwitchCanvas()) return;

  if (showsOtherCanvas) prepareCanvasChange();

  const res = undoManager.redo();

  if (res) {
    layerManager.resync(canvasId);
    currentFileManager.setHasUnsavedChanges(true);

    if (showsOtherCanvas) autoAlign.collectAlignPoints();
  }
};

export default {
  redo,
  undo,
};
