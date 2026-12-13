import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { getDocumentGeneration } from '@core/helpers/browserCopies/signals';
import type { IBatchCommand } from '@core/interfaces/IHistory';

// New clears the existing root. Open can swap the root before the new file identity is published.
// Both can reuse the same canvas ID and layer titles while a converter or dialog is pending.
export const captureImportDestination = () => {
  const generation = getDocumentGeneration();
  const content = document.getElementById('svgcontent');
  const { activeCanvasId } = useCanvasesStore.getState();

  const isCurrent = () =>
    generation === getDocumentGeneration() &&
    content === document.getElementById('svgcontent') &&
    activeCanvasId === useCanvasesStore.getState().activeCanvasId;

  // Open keeps the old SVG for Undo. Remove only this import's staged nodes from that tree.
  // New empties the existing root, so never replay an old batch against the live document.
  const discardDetached = (batch: IBatchCommand) => {
    if (content && !content.isConnected && !batch.isEmpty()) batch.unapply(undefined);
  };

  return { discardDetached, isCurrent };
};
