import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { getSVGCanvas, getSVGEditor } from '@core/helpers/svg-editor-helper';

/** Resolve a pen gesture while its original canvas still owns the working layer and history. */
export const finishCanvasPath = ({ replayingHistory = false } = {}): void => {
  const { mouseMode } = useCanvasStore.getState();

  if (mouseMode === 'pathedit') {
    getSVGEditor().clickSelect(false);
  } else if (mouseMode === 'path') {
    const { pathActions } = getSVGCanvas();

    if (!pathActions.hasDrawingPath()) return;

    // Undo and redo have already chosen their command. Committing here would replace that step.
    if (replayingHistory) pathActions.clear();
    else pathActions.finishPath(false);
  }
};
