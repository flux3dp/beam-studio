import { match } from 'ts-pattern';

import previewRegionIndicator from '@core/app/actions/canvas/preview-region-indicator';
import curveSelectUrl from '@core/app/icons/left-panel/curve-select.svg?url';
import { clear as clearPathActions, finishPath } from '@core/app/svgedit/operations/pathActions';
import textActions from '@core/app/svgedit/text/textactions';
import { finishWarp } from '@core/app/svgedit/warp/draft';

import type { CanvasMouseMode } from '../canvasStore';
import { useCanvasStore } from '../canvasStore';

// syntactic sugar to get/set mouse mode
export const getMouseMode = (): CanvasMouseMode => {
  return useCanvasStore.getState().mouseMode;
};

export const setMouseMode = (mode: CanvasMouseMode) => {
  const currentMode = getMouseMode();

  if (currentMode === mode) return;

  finishWarp();

  if (currentMode === 'path') {
    finishPath();
    clearPathActions();
  }

  useCanvasStore.setState({ mouseMode: mode });

  if (currentMode === 'textedit') textActions.clear();
};

/**
 * Put the nodes away before switching tools from node editing, the way the select tool does: the
 * nodes are hidden and the path is handed back selected. setMouseMode cannot do this itself,
 * because pathActions.clear() leaves node editing by calling setMouseMode (back to the mode node
 * editing was entered from), so callers that switch tools call this first.
 */
export const leaveNodeEditing = (): void => {
  if (getMouseMode() === 'pathedit') clearPathActions();
};

export const setCursor = (cursor: string, objectsCursor?: string) => {
  const innerEngravingCanvas = document.getElementById('inner-engraving-canvas');
  const workarea = document.getElementById('workarea');
  const svgEditor = document.getElementById('svg_editor');
  const layers = svgEditor?.getElementsByTagName('g');

  if (innerEngravingCanvas) innerEngravingCanvas.style.cursor = cursor;

  if (workarea) workarea.style.cursor = cursor;

  if (layers) {
    Array.from(layers).forEach((layer) => {
      if (layer.classList.contains('lock')) layer.style.cursor = cursor;
      else layer.style.cursor = objectsCursor || cursor;
    });
  }
};

export const setCursorAccordingToMouseMode = (mode?: CanvasMouseMode) => {
  const mouseMode = mode ?? getMouseMode();

  match(mouseMode)
    .with('select', 'measure', () => setCursor('auto', 'move'))
    .with('pre_preview', 'preview', () => setCursor('url(img/camera-cursor.svg) 9 12, cell'))
    .with('auto-focus', () => setCursor('url(img/auto-focus-cursor.svg) 16 12, cell'))
    .with('curve-engraving', () => setCursor(`url(${curveSelectUrl}) 25 7, cell`))
    .with('rotate', () => setCursor('url(core-img/rotate.png) 12 12, auto'))
    .with('warp', 'pathedit', 'textedit', () => setCursor('auto'))
    .with('line', 'ellipse', 'rect', 'polygon', 'path', () => setCursor('crosshair'))
    .with('text', 'fit-text', () => setCursor('text'))
    .otherwise(() => setCursor('auto'));
};

useCanvasStore.subscribe(
  (state) => state.mouseMode,
  (mouseMode, previousMode) => {
    // Measuring only borrows Select's pointer. The overlay supplies the cursor
    // via CSS so this round-trip leaves the scene's inline styles untouched.
    if (mouseMode === 'measure' || (previousMode === 'measure' && mouseMode === 'select')) return;

    // The warp overlay owns its cursor. Writing cursors onto scene groups here would leak into a checkpoint.
    // Leaving it does write them: with continuous drawing it was entered from a drawing tool's crosshair.
    if (!['shear', 'warp'].includes(mouseMode)) setCursorAccordingToMouseMode(mouseMode);

    if (mouseMode !== 'preview' && mouseMode !== 'pre_preview') previewRegionIndicator.hide();
  },
);
