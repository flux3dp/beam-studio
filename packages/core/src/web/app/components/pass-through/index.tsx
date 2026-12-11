import React from 'react';

import alertCaller from '@core/app/actions/alert-caller';
import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import { isMultiCanvasDocument } from '@core/app/stores/canvases/canvasesStore';
import i18n from '@core/helpers/i18n';

import PassThrough from './PassThrough';
import { PassThroughProvider } from './PassThroughContext';

export const showPassThrough = (onClose?: () => void): Promise<void> => {
  const dialogId = 'pass-through';

  // slicing turns passthrough off for the whole document and would slice only the canvas being
  // edited: refused until every canvas can be sliced together (docs/prd/multi-canvas.md, PR 8)
  if (isMultiCanvasDocument()) {
    alertCaller.popUp({ message: i18n.lang.beambox.right_panel.canvas_panel.passthrough_single_canvas });
    onClose?.();

    return Promise.resolve();
  }

  if (isIdExist(dialogId)) {
    popDialogById(dialogId);
  }

  return new Promise<void>((resolve) => {
    addDialogComponent(
      dialogId,
      <PassThroughProvider>
        <PassThrough
          onClose={() => {
            resolve();
            popDialogById(dialogId);
            onClose?.();
          }}
        />
      </PassThroughProvider>,
    );
  });
};
