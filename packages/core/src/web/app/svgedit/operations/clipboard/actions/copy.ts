import alertCaller from '@core/app/actions/alert-caller';
import alertConstants from '@core/app/constants/alert-constants';
import { currentBitmap } from '@core/app/svgedit/bitmapInstances/model';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import selectionManager from '@core/app/svgedit/selection';
import i18n from '@core/helpers/i18n';
import type { ClipboardCopy } from '@core/interfaces/Clipboard';

import { captureDestination } from '../helpers/destination';
import { clipboardCore } from '../singleton';

export const reportWriteError = (error: Error, operation: 'copy' | 'cut') => {
  alertCaller.popUp({
    message: `${i18n.lang.beambox.context_menu[operation]} — ${error.message || i18n.lang.alert.error}`,
    type: alertConstants.SHOW_POPUP_WARNING,
  });
};

/** Capture the selection and history before yielding. A user may keep editing on the same layer. */
export const prepareCopy = async (elems: Element[]): Promise<ClipboardCopy | null> => {
  const backend = clipboardCore;
  const destinationIsCurrent = captureDestination();
  const selection = selectionManager.getSelectedElements();
  const { version } = useHistoryStore.getState();
  const copy = await backend.copyElements(elems.map(currentBitmap));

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
  const copy = await prepareCopy(elems);

  if (copy?.error) reportWriteError(copy.error, 'copy');
};

export const copySelectedElements = async (): Promise<void> => {
  const copy = await prepareSelectedCopy();

  if (!copy?.isCurrent()) return;

  selectionManager.tempGroupSelectedElements();

  if (copy.error) reportWriteError(copy.error, 'copy');
};
