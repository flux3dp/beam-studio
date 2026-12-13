import { createElement } from 'react';

import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import alertCaller from '@core/app/actions/alert-caller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import alertConstants from '@core/app/constants/alert-constants';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { isCanvasSwitchLocked } from '@core/app/svgedit/canvases/canvasLock';
import {
  addCanvas,
  deleteCanvas,
  duplicateCanvas,
  getAddCanvasBlocker,
  hasCanvasContent,
  renameCanvas,
  switchCanvas,
} from '@core/app/svgedit/canvases/canvasManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import i18n from '@core/helpers/i18n';

const getLang = () => i18n.lang.beambox.right_panel.canvas_panel;

/**
 * Show a canvas; false when the editor is busy. While a job, a frame, an import or a generator holds
 * the canvas being edited, say so instead of doing nothing.
 */
export const switchCanvasWithFeedback = (canvasId: string): boolean => {
  if (switchCanvas(canvasId)) return true;

  if (isCanvasSwitchLocked()) {
    MessageCaller.openMessage({
      content: getLang().switch_busy,
      duration: 3,
      key: 'canvas-switch-busy',
      level: MessageLevel.INFO,
    });
  }

  return false;
};

/** Says why no canvas can be added to this document; false when one can */
const showAddCanvasBlocker = (): boolean => {
  const blocker = getAddCanvasBlocker();

  if (!blocker) return false;

  alertCaller.popUp({
    message: match(blocker)
      .with('inner-engraving', () => getLang().add_canvas_unavailable_inner_engraving)
      .with('print-and-cut', () => getLang().add_canvas_unavailable_print_and_cut)
      .exhaustive(),
  });

  return true;
};

/** Add a canvas, or say why a canvas cannot be added to this document */
export const addCanvasWithFeedback = (): null | string => (showAddCanvasBlocker() ? null : addCanvas());

/** Duplicate a canvas and show the copy, or say why a canvas cannot be added */
export const duplicateCanvasWithFeedback = (canvasId: string): null | string =>
  showAddCanvasBlocker() ? null : duplicateCanvas(canvasId);

/** Rename a canvas; returns the message to show beside the field, or null when the rename is done */
export const renameCanvasWithFeedback = (canvasId: string, name: string): null | string =>
  match(renameCanvas(canvasId, name))
    .with('empty', () => getLang().name_empty)
    .with('taken', () => getLang().name_taken)
    .with('ok', 'unchanged', () => null)
    .exhaustive();

/**
 * Delete a canvas. A canvas with something drawn on it (hidden and locked layers count) is deleted
 * only after the user confirms; an empty one goes at once and can be brought back with Undo.
 * Resolves to whether it was deleted.
 */
export const deleteCanvasWithFeedback = async (canvasId: string): Promise<boolean> => {
  const canvas = useCanvasesStore.getState().canvases.find(({ id }) => id === canvasId);

  if (!canvas || isCanvasSwitchLocked()) return false;

  if (hasCanvasContent(canvasId)) {
    const count = layerManager.getCanvasLayers(canvasId).length;
    const message =
      count === 1
        ? sprintf(getLang().delete_confirm_one, canvas.name)
        : sprintf(getLang().delete_confirm, { count, name: canvas.name });
    const isConfirmed = await new Promise<boolean>((resolve) => {
      alertCaller.popUp({
        buttonType: alertConstants.CONFIRM_CANCEL,
        message: createElement('span', null, message),
        onCancel: () => resolve(false),
        onClose: () => resolve(false),
        onConfirm: () => resolve(true),
      });
    });

    if (!isConfirmed) return false;
  }

  return deleteCanvas(canvasId);
};
