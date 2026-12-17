import progressCaller from '@core/app/actions/progress-caller';
import { isMobile } from '@core/app/stores/screenStore';
import undoManager from '@core/app/svgedit/history/undoManager';
import selectionManager from '@core/app/svgedit/selection';
import i18n from '@core/helpers/i18n';
import { reportImageEditError } from '@core/helpers/image-edit-panel/useImageEditTask';

import { prepareStamp } from './artwork';
import { canMakeStamp } from './selection';

let preparing = false;

export async function openStamp(show: (props: Awaited<ReturnType<typeof prepareStamp>>, release: () => void) => void) {
  const [element] = selectionManager.getSelectedElements();

  if (preparing || isMobile() || !canMakeStamp(element)) return;

  const id = 'prepare-stamp';
  const timer = window.setTimeout(() => {
    progressCaller.openNonstopProgress({ id, message: i18n.lang.beambox.photo_edit_panel.processing, showTips: true });
  }, 240);

  preparing = true;
  try {
    const props = await prepareStamp(element);
    const release = () => {
      if (props.image !== element) URL.revokeObjectURL(props.src);
    };

    if (
      !element.isConnected ||
      selectionManager.getSelectedElements()[0] !== element ||
      props.selection.revision !== undoManager.getRevision()
    ) {
      release();

      return;
    }

    show(props, release);
  } catch (error) {
    reportImageEditError(error);
  } finally {
    window.clearTimeout(timer);
    progressCaller.popById(id);
    preparing = false;
  }
}
