/**
 * Which layer groups belong to the active canvas, for code that reads the SVG directly instead of
 * going through layerManager (output preparation, preflight checks, snapping). Light on purpose:
 * it depends on the canvases store only, so any module can import it.
 *
 * For a single-canvas document every helper here is the identity (an empty selector, `true`, the
 * same list), so the callers behave exactly as before.
 */
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';

import { CANVAS_ID_ATTR, CANVAS_METADATA_CLASS } from './constants';

const escapeAttributeValue = (value: string): string => value.replace(/["\\]/g, '\\$&');

/**
 * An attribute selector to append to a layer-group selector (`g.layer${…}`) so it matches the given
 * canvas's groups only. Empty when the document has one canvas.
 */
export const getCanvasLayerSelector = (canvasId = useCanvasesStore.getState().activeCanvasId): string => {
  const { canvases } = useCanvasesStore.getState();

  if (canvases.length <= 1) return '';

  return canvasId === canvases[0].id
    ? `:not([${CANVAS_ID_ATTR}])`
    : `[${CANVAS_ID_ATTR}="${escapeAttributeValue(canvasId)}"]`;
};

/** Whether a top-level layer group belongs to the given canvas (the active one by default) */
export const isLayerOnCanvas = (group: Element, canvasId = useCanvasesStore.getState().activeCanvasId): boolean => {
  const { canvases } = useCanvasesStore.getState();

  if (canvases.length <= 1) return true;

  return (group.getAttribute(CANVAS_ID_ATTR) || canvases[0].id) === canvasId;
};

/** The groups of `groups` that belong to the given canvas (the active one by default), in their order */
export const filterCanvasLayers = <T extends Element>(groups: Iterable<T>, canvasId?: string): T[] =>
  Array.from(groups).filter((group) => isLayerOnCanvas(group, canvasId));

/**
 * Whether a direct child of `#svgcontent` takes part in editing on the active canvas: a layer group
 * of the active canvas, or anything that is not a layer group (the multi-selection's temporary group).
 */
export const isEditableRootChild = (child: Element): boolean =>
  !(child.tagName === 'g' && child.classList.contains('layer')) || isLayerOnCanvas(child);

/** The name to show for the canvas a job or a picture was made from, or null for a single-canvas document */
export const getActiveCanvasLabel = (): null | string => {
  const { activeCanvasId, canvases } = useCanvasesStore.getState();

  if (canvases.length <= 1) return null;

  return canvases.find(({ id }) => id === activeCanvasId)?.name ?? null;
};

/** The first canvas of the document: the one the file cover shows and a reopened file starts on */
export const getFirstCanvasId = (): string => useCanvasesStore.getState().canvases[0].id;

/**
 * Remove from a detached copy of the scene root every layer group of another canvas, and the
 * registry, so the copy draws one canvas. Does nothing for a single-canvas document.
 */
export const pruneToCanvas = (root: Element, canvasId = useCanvasesStore.getState().activeCanvasId): void => {
  if (useCanvasesStore.getState().canvases.length <= 1) return;

  Array.from(root.children).forEach((child) => {
    const isLayer = child.tagName === 'g' && child.classList.contains('layer');
    const isRegistry = child.tagName.toLowerCase() === 'metadata' && child.classList.contains(CANVAS_METADATA_CLASS);

    if (isRegistry || (isLayer && !isLayerOnCanvas(child, canvasId))) child.remove();
  });
};

/**
 * Whether a direct child of `#svgcontent` stays out of a job's scene for `canvasId`: a layer group
 * of another canvas, or the canvas registry (a job is an ordinary single scene).
 */
export const isOutsideCanvasScene = (child: Node, canvasId: string): boolean => {
  if (child.nodeType !== Node.ELEMENT_NODE) return false;

  const element = child as Element;

  if (element.tagName.toLowerCase() === 'metadata') return element.classList.contains(CANVAS_METADATA_CLASS);

  return element.tagName === 'g' && element.classList.contains('layer') && !isLayerOnCanvas(element, canvasId);
};
