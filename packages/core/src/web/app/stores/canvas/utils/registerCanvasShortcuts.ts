import type React from 'react';

import FnWrapper from '@core/app/actions/beambox/svgeditor-function-wrapper';
import { clickSelect } from '@core/app/actions/canvas/clickSelect';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { isMobile } from '@core/app/stores/screenStore';
import { insertKeyboardShape } from '@core/app/svgedit/operations/insertKeyboardShape';
import selectionManager from '@core/app/svgedit/selection';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import type { HashMapKey } from '@core/helpers/hashHelper';
import { isAtPage } from '@core/helpers/hashHelper';
import shortcuts from '@core/helpers/shortcuts';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { useCanvasStore } from '../canvasStore';
import type { CanvasMouseMode } from '../canvasStore';

import { leaveNodeEditing, setMouseMode } from './mouseMode';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

type ConditionChecker = {
  targetMode?: CanvasMode;
  targetPage?: HashMapKey;
};

const checkPageAndMode = ({ targetMode = CanvasMode.Draw, targetPage = 'editor' }: ConditionChecker = {}) => {
  if (!isAtPage(targetPage)) return false;

  const { mode } = useCanvasStore.getState();

  return mode === targetMode;
};

/**
 * Esc leaves Path Preview like its End Preview button, but not while a dialog is open over the
 * preview (that Esc belongs to the dialog) or while typing in an editable element.
 */
const exitPathPreview = () => {
  const isDialogOpen = Array.from(document.querySelectorAll<HTMLElement>('.ant-modal-wrap')).some(
    (wrap) => wrap.style.display !== 'none',
  );

  if (isDialogOpen || (document.activeElement as HTMLElement | null)?.isContentEditable) return;

  useCanvasStore.getState().togglePathPreview();
};

/**
 * Inner engraving is not a CanvasMode, so it is checked on its own: the 2D drawing tools have no 3D
 * counterpart (DrawingToolButtonGroup hides their buttons) and would only leave the 3D canvas with
 * a crosshair cursor and nothing to draw.
 */
const drawWith = (mode: CanvasMouseMode) => () => {
  leaveNodeEditing();

  // Match the Pen button. A selected path's resize handles can cover its free ends.
  if (mode === 'path') selectionManager.clearSelection();

  setMouseMode(mode);
};

const shortcutsMap: Array<{
  callback: () => void;
  condition?: ConditionChecker;
  keys: string[];
  supportedIn3D?: boolean;
}> = [
  { callback: drawWith('line'), keys: ['\\'], supportedIn3D: false },
  { callback: drawWith('ellipse'), keys: ['c'], supportedIn3D: false },
  { callback: drawWith('rect'), keys: ['m'], supportedIn3D: false },
  { callback: drawWith('path'), keys: ['p'], supportedIn3D: false },
  // like a right click: leaves node editing with the path still selected, keeps any other selection
  { callback: () => clickSelect(false), keys: ['v'] },
  { callback: () => useCanvasStore.getState().toggleDrawerMode('element-panel'), keys: ['e'] },
  { callback: () => FnWrapper.importEditorImage(), keys: ['i'] },
  { callback: exitPathPreview, condition: { targetMode: CanvasMode.PathPreview }, keys: ['Escape'] },
];

export const registerCanvasShortcuts = () => {
  const unsubscribes = Array.of<() => void>();

  shortcutsMap.forEach(({ callback, condition, keys, supportedIn3D = true }) => {
    const handler = () => {
      if (!supportedIn3D && isInnerEngravingActive()) return;

      if (checkPageAndMode(condition)) callback();
    };

    unsubscribes.push(shortcuts.on(keys, handler));
  });

  return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
};

const hasModifier = (e: KeyboardEvent | React.KeyboardEvent) => e.altKey || e.ctrlKey || e.metaKey || e.shiftKey;

/**
 * Keys that act only while keyboard focus is on the 2D canvas itself (#workarea, not a control
 * inside it): with the rectangle or oval tool armed, Enter adds that shape in the middle of the view.
 * The window-wide shortcuts above are not registered on mobile, so there M and C arm the two tools
 * here as well; on desktop they stay with the shortcuts alone.
 */
export const handleCanvasKeyDown = (e: React.KeyboardEvent<HTMLElement>): void => {
  if (e.target !== e.currentTarget || e.nativeEvent.isComposing || hasModifier(e)) return;

  if (!checkPageAndMode() || isInnerEngravingActive()) return;

  if (e.key === 'Enter') {
    const { mouseMode } = useCanvasStore.getState();

    if (e.repeat || (mouseMode !== 'rect' && mouseMode !== 'ellipse')) return;

    // in the middle of a pointer gesture
    if (svgCanvas?.getStarted()) return;

    e.preventDefault();
    insertKeyboardShape(mouseMode);

    return;
  }

  if (isMobile() && !e.repeat) {
    const key = e.key.toLowerCase();

    if (key === 'm' || key === 'c') {
      e.preventDefault();
      drawWith(key === 'm' ? 'rect' : 'ellipse')();
    }
  }
};
