import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';

import type { CanvasRecord } from '@core/app/svgedit/canvases/constants';
import { FIRST_CANVAS_ID } from '@core/app/svgedit/canvases/constants';

export interface CanvasesStoreState {
  /** The canvas being edited: the Layers list, the drawing and the source of the next job */
  activeCanvasId: string;
  /** Canvases of the open document in pane order; the first one owns the untagged layers */
  canvases: CanvasRecord[];
}

/**
 * Passive mirror of the document's canvases, rebuilt from the SVG by layerManager on every load,
 * resync and switch; layerManager is its only writer. It is document-local (each editor tab has its
 * own) and never saved: the registry lives in the SVG itself.
 */
export const useCanvasesStore = create(
  subscribeWithSelector<CanvasesStoreState>(() => ({
    activeCanvasId: FIRST_CANVAS_ID,
    canvases: [{ id: FIRST_CANVAS_ID, name: '' }],
  })),
);

/** Whether the open document has more than one canvas */
export const isMultiCanvasDocument = (): boolean => useCanvasesStore.getState().canvases.length > 1;

export const useIsMultiCanvas = (): boolean => useCanvasesStore((state) => state.canvases.length > 1);
