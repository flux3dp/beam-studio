import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import { eventEmitter } from '@core/app/contexts/DialogContext';

import QueueCanvasPicker from './QueueCanvasPicker';

const id = 'queue-canvas-picker';

type Options = Omit<React.ComponentProps<typeof QueueCanvasPicker>, 'onClose'> & { signal: AbortSignal };

export function pickQueueCanvases({ signal, ...props }: Options): Promise<null | string[]> {
  if (signal.aborted || isIdExist(id)) return Promise.resolve(null);

  return new Promise((resolve) => {
    const cancel = () => close(null);
    const close = (ids: null | string[]) => {
      signal.removeEventListener('abort', cancel);
      eventEmitter.off('CLEAR_ALL_DIALOG_COMPONENTS', cancel);
      popDialogById(id);
      resolve(ids);
    };

    signal.addEventListener('abort', cancel);
    eventEmitter.on('CLEAR_ALL_DIALOG_COMPONENTS', cancel);
    addDialogComponent(id, <QueueCanvasPicker {...props} onClose={close} />);
  });
}
