import { create } from 'zustand';

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';

// Pin the player while the compiler visits the other canvases. Remounting
// PathPreview would start a competing calculation on the same parser socket.
export const usePinnedPreviewCanvas = create<null | string>(() => null);

export const usePreviewCanvases = () => {
  const pinned = usePinnedPreviewCanvas();
  const { activeCanvasId, canvases } = useCanvasesStore();

  return { activeCanvasId: pinned ?? activeCanvasId, canvases };
};
