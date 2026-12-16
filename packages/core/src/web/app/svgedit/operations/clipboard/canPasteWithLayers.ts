import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { getDocumentGeneration, isCapturePaused } from '@core/helpers/browserCopies/signals';

import { useClipboardStore } from './useClipboardStore';

/** No native clipboard reads while building the Edit menu. Verify the signature on invocation. */
export const canPasteWithLayers = (): boolean => {
  const { layerCopy } = useClipboardStore.getState();
  const { activeCanvasId, canvases } = useCanvasesStore.getState();

  return Boolean(
    layerCopy &&
      !isCapturePaused() &&
      layerCopy.generation === getDocumentGeneration() &&
      layerCopy.root.deref() === document.getElementById('svgcontent') &&
      layerCopy.sourceId !== activeCanvasId &&
      canvases.some(({ id }) => id === layerCopy.sourceId),
  );
};
