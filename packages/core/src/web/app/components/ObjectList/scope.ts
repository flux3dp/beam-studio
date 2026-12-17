import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { getDocumentGeneration } from '@core/helpers/browserCopies/signals';

/** A layer the object list shows: its live group and its current name (names are the layer keys elsewhere) */
export interface ScopedLayer {
  group: SVGGElement;
  name: string;
}

/**
 * The layers the object list shows, bottom to top as they paint.
 *
 * The one place the list enumerates layers. Counts, ranges, search text and drop targets are all
 * built from this, so when multi-canvas lands it filters to the active canvas here (layers carry
 * `data-canvas-id`; untagged layers belong to the first canvas) and nothing else changes.
 */
export const getScopedLayers = (): ScopedLayer[] =>
  layerManager.getAllLayers().map((layer) => ({ group: layer.getGroup(), name: layer.getName() }));

/**
 * Identifies the document (and the canvas) the list is showing. View state, pending edits and
 * confirmations made in one scope are dropped when it changes.
 */
export const getScopeKey = (): string => `${getDocumentGeneration()}:${useCanvasesStore.getState().activeCanvasId}`;
