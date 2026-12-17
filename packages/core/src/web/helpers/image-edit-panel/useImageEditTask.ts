import { useCallback, useLayoutEffect, useRef } from 'react';

import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import progressCaller from '@core/app/actions/progress-caller';
import { originalUrl } from '@core/app/svgedit/bitmapInstances/model';
import i18n from '@core/helpers/i18n';

type Task = { id: string; preview: boolean; timer?: ReturnType<typeof setTimeout> };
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

    if (task.timer !== undefined) clearTimeout(task.timer);
    else progressCaller.popById(task.id);
  }, []);

  useLayoutEffect(() => cancel, [cancel, element, src]);

  const run = useCallback(
    async (work: Work, { id = 'photo-edit-processing', preview = false } = {}) => {
      if (active.current && !active.current.preview) return;

      const task: Task = { id, preview };
      const isCurrent = () => active.current === task && element.isConnected && originalUrl(element) === src;
      const showProgress = () => {
        task.timer = undefined;
        progressCaller.openNonstopProgress({ id, message: i18n.lang.beambox.photo_edit_panel.processing });
      };

      // A fast preview must not flash a second modal over the photo. Keep an already
      // visible progress dialog when a newer preview supersedes the same operation.
      if (active.current?.id !== id || active.current.timer !== undefined) {
        cancel();

        if (preview) task.timer = setTimeout(showProgress, 300);
        else showProgress();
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
