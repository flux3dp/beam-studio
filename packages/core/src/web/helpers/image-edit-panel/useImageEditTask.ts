import { useCallback, useLayoutEffect, useRef } from 'react';

import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import progressCaller from '@core/app/actions/progress-caller';
import { originalUrl } from '@core/app/svgedit/bitmapInstances/model';
import i18n from '@core/helpers/i18n';

type Task = { id: string; preview: boolean };
type Work = (isCurrent: () => boolean) => Promise<void>;

export const reportImageEditError = (error: unknown) => {
  console.error('Image edit failed', error);
  MessageCaller.openMessage({ content: i18n.lang.beambox.ai_generate.upload.read_failed, level: MessageLevel.ERROR });
};

/** Only previews can be superseded. A commit owns the dialog until it finishes or is cancelled. */
export const useImageEditTask = (element: SVGElement, src: string) => {
  const active = useRef<null | Task>(null);
  const cancel = useCallback(() => {
    const task = active.current;

    if (!task) return;

    active.current = null;
    progressCaller.popById(task.id);
  }, []);

  useLayoutEffect(() => cancel, [cancel, element, src]);

  const run = useCallback(
    async (work: Work, { id = 'photo-edit-processing', preview = false } = {}) => {
      if (active.current && !active.current.preview) return;

      const task = { id, preview };
      const isCurrent = () => active.current === task && element.isConnected && originalUrl(element) === src;

      if (active.current?.id !== id) {
        cancel();
        progressCaller.openNonstopProgress({ id, message: i18n.lang.beambox.photo_edit_panel.processing });
      }

      active.current = task;

      try {
        await work(isCurrent);
      } catch (error) {
        if (isCurrent()) reportImageEditError(error);
      } finally {
        if (active.current === task) cancel();
      }
    },
    [cancel, element, src],
  );

  return { cancel, run };
};
