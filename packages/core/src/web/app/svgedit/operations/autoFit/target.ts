import { currentBitmap } from '@core/app/svgedit/bitmapInstances/model';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import { captureDestination } from '@core/app/svgedit/operations/clipboard/helpers/destination';
import selectionManager from '@core/app/svgedit/selection';

/** The original SVG node can remain mounted when another canvas is shown. A bitmap
 * promotion during a paste, on the other hand, replaces the node in the same selection. */
export const captureAutoFitTarget = (element: SVGElement) => {
  const destinationIsCurrent = captureDestination();
  const selection = selectionManager.getSelectedElements();
  const { version } = useHistoryStore.getState();

  return () =>
    destinationIsCurrent() &&
    version === useHistoryStore.getState().version &&
    selection === selectionManager.getSelectedElements() &&
    selection.length === 1 &&
    selection[0] === element &&
    Boolean(document.getElementById('svgcontent')?.contains(currentBitmap(element)));
};
