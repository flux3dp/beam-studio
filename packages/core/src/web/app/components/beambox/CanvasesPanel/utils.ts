import { match } from 'ts-pattern';

import alertCaller from '@core/app/actions/alert-caller';
import { addCanvas, getAddCanvasBlocker, renameCanvas, switchCanvas } from '@core/app/svgedit/canvases/canvasManager';
import i18n from '@core/helpers/i18n';

const getLang = () => i18n.lang.beambox.right_panel.canvas_panel;

/** Show a canvas; false when the editor is busy (Path Preview, an output being prepared) */
export const switchCanvasWithFeedback = (canvasId: string): boolean => switchCanvas(canvasId);

/** Add a canvas, or say why a canvas cannot be added to this document */
export const addCanvasWithFeedback = (): null | string => {
  const blocker = getAddCanvasBlocker();

  if (blocker) {
    alertCaller.popUp({
      message: match(blocker)
        .with('inner-engraving', () => getLang().add_canvas_unavailable_inner_engraving)
        .with('print-and-cut', () => getLang().add_canvas_unavailable_print_and_cut)
        .exhaustive(),
    });

    return null;
  }

  return addCanvas();
};

/** Rename a canvas; returns the message to show beside the field, or null when the rename is done */
export const renameCanvasWithFeedback = (canvasId: string, name: string): null | string =>
  match(renameCanvas(canvasId, name))
    .with('empty', () => getLang().name_empty)
    .with('taken', () => getLang().name_taken)
    .with('ok', 'unchanged', () => null)
    .exhaustive();
