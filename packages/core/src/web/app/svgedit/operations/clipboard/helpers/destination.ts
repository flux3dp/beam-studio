import layerManager from '@core/app/svgedit/layer/layerManager';
import { getDocumentGeneration } from '@core/helpers/browserCopies/signals';

import { useClipboardStore } from '../useClipboardStore';

// A file open may swap the root before updating the current layer and publishing its identity.
export const capturePasteCanvas = () => {
  const generation = getDocumentGeneration();
  const canvas = layerManager.getActiveCanvasId();
  const root = document.getElementById('svgcontent');

  return () =>
    generation === getDocumentGeneration() &&
    root === document.getElementById('svgcontent') &&
    canvas === layerManager.getActiveCanvasId();
};

// Layer names can be reused. Capture the actual node before yielding to the clipboard,
// including the write side of Duplicate.
export const captureDestination = () => {
  const canvasIsCurrent = capturePasteCanvas();
  const group = layerManager.getCurrentLayerElement();
  const locked = group?.getAttribute('data-lock');
  const display = group?.getAttribute('display');

  return () =>
    group !== null &&
    group.isConnected &&
    canvasIsCurrent() &&
    group === layerManager.getCurrentLayerElement() &&
    group.getAttribute('data-lock') === locked &&
    group.getAttribute('display') === display;
};

// A new copy can also replace the symbol and STL maps used to resolve a pending read.
export const captureRead = (destinationIsCurrent = captureDestination()) => {
  const { writeRequest } = useClipboardStore.getState();

  return () => destinationIsCurrent() && writeRequest === useClipboardStore.getState().writeRequest;
};
