import alertCaller from '@core/app/actions/alert-caller';
import alertConstants from '@core/app/constants/alert-constants';
import { currentBitmap } from '@core/app/svgedit/bitmapInstances/model';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import selectionManager from '@core/app/svgedit/selection';
import { getDocumentGeneration } from '@core/helpers/browserCopies/signals';
import i18n from '@core/helpers/i18n';
import type { ClipboardCopy } from '@core/interfaces/Clipboard';

import { captureDestination } from '../helpers/destination';
import { captureLayers } from '../layers/capture';
import { clipboardCore } from '../singleton';
import { useClipboardStore } from '../useClipboardStore';

export const reportWriteError = (error: Error, operation: 'copy' | 'cut') => {
  alertCaller.popUp({
    message: `${i18n.lang.beambox.context_menu[operation]} — ${error.message || i18n.lang.alert.error}`,
    type: alertConstants.SHOW_POPUP_WARNING,
  });
};

/** Capture the selection and history before yielding. A user may keep editing on the same layer. */
export const prepareCopy = async (elems: Element[], explicitCopy = false): Promise<ClipboardCopy | null> => {
  const backend = clipboardCore;
  const destinationIsCurrent = captureDestination();
  const selection = selectionManager.getSelectedElements();
  const { version } = useHistoryStore.getState();
  let layers: ReturnType<typeof captureLayers>;

  if (explicitCopy) {
    try {
      layers = captureLayers(elems);
    } catch (error) {
      // Supporting an additional paste mode must never prevent the normal copy.
      console.warn('Cannot capture clipboard layers', error);
    }
  }

  const copy = await backend.copyElements(elems.map(currentBitmap));
  const { signature } = useClipboardStore.getState();

  // Switching canvas during an OS write can invalidate the selection but not the captured copy.
  if (layers && signature && copy?.isCurrent() && !copy.error && layers.generation === getDocumentGeneration()) {
    useClipboardStore.setState({ layerCopy: { ...layers, signature } });
  }

  if (
    !copy ||
    !copy.isCurrent() ||
    backend !== clipboardCore ||
    !destinationIsCurrent() ||
    selection !== selectionManager.getSelectedElements() ||
    version !== useHistoryStore.getState().version
  ) {
    return null;
  }

  return { ...copy, isCurrent: () => copy.isCurrent() && destinationIsCurrent() };
};

export const prepareSelectedCopy = () => prepareCopy(selectionManager.getSelectedElements(true));

export const copyElements = async (elems: Element[]): Promise<void> => {
  const copy = await prepareCopy(elems, true);

  if (copy?.error) reportWriteError(copy.error, 'copy');
};

export const copySelectedElements = async (): Promise<void> => {
  const copy = await prepareCopy(selectionManager.getSelectedElements(true), true);

  if (!copy?.isCurrent()) return;

  selectionManager.tempGroupSelectedElements();

  if (copy.error) reportWriteError(copy.error, 'copy');
};
