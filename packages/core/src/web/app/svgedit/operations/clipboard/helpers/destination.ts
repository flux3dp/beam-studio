import layerManager from '@core/app/svgedit/layer/layerManager';
import { getDocumentGeneration } from '@core/helpers/browserCopies/signals';

import { useClipboardStore } from '../useClipboardStore';

// A layer name (and even a canvas id) can be reused in a different document. Capture
// the actual node before yielding to the clipboard, including the write side of Duplicate.
export const captureDestination = () => {
  const generation = getDocumentGeneration();
  const canvas = layerManager.getActiveCanvasId();
  const group = layerManager.getCurrentLayerElement();
  const locked = group?.getAttribute('data-lock');
  const display = group?.getAttribute('display');

  return () =>
    group !== null &&
    generation === getDocumentGeneration() &&
    canvas === layerManager.getActiveCanvasId() &&
    group === layerManager.getCurrentLayerElement() &&
    group.getAttribute('data-lock') === locked &&
    group.getAttribute('display') === display;
};

// A new copy can also replace the symbol and STL maps used to resolve a pending read.
export const captureRead = (destinationIsCurrent = captureDestination()) => {
  const { writeVersion } = useClipboardStore.getState();

  return () => destinationIsCurrent() && writeVersion === useClipboardStore.getState().writeVersion;
};
