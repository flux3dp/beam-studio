import { currentBitmap } from '@core/app/svgedit/bitmapInstances/model';
import selectionManager from '@core/app/svgedit/selection';

import { captureDestination } from '../helpers/destination';
import { clipboardCore } from '../singleton';

export const copyElements = async (elems: Element[]): Promise<void> => {
  await clipboardCore.copyElements(elems.map(currentBitmap));
};

export const copySelectedElements = async (): Promise<void> => {
  const destinationIsCurrent = captureDestination();
  const selectedElems = selectionManager.getSelectedElements(true);

  await copyElements(selectedElems);

  if (destinationIsCurrent() && selectedElems === selectionManager.getSelectedElements()) {
    selectionManager.tempGroupSelectedElements();
  }
};
