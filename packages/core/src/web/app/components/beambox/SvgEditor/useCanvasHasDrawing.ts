import { useCallback, useSyncExternalStore } from 'react';

import { CanvasElements } from '@core/app/constants/canvasElements';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { getCanvasLayerSelector } from '@core/app/svgedit/canvases/scope';

/**
 * Anything drawn on the 2D canvas: an element in a layer (the document, or a preview a dialog draws
 * into it before it is committed, such as the material test, array or offset preview) or a camera
 * preview photo under the document. A layer's own `title` and `filter` do not count.
 */
const getDrawingSelector = (): string =>
  [
    // the canvas being edited of a multi-canvas document: a new canvas is an empty one
    `#svgcontent g.layer${getCanvasLayerSelector()} > ${CanvasElements.defElems.map((tag) => `:not(${tag})`).join('')}`,
    '#previewSvg image',
  ].join(', ');

export const hasCanvasDrawing = (): boolean => document.querySelector(getDrawingSelector()) !== null;

/**
 * Whether anything is drawn on the canvas, kept up to date while `enabled`. It watches the canvas
 * for added and removed nodes only while enabled, so a caller that needs it rarely costs nothing
 * the rest of the time. Read during render, so the answer is right on the first frame too.
 */
const useCanvasHasDrawing = (enabled: boolean): boolean => {
  const subscribe = useCallback(
    (onChange: () => void) => {
      // the document (svgcontent) and the camera preview (previewSvg) both live in svgroot
      const root = enabled ? document.getElementById('svgroot') : null;

      if (!root || typeof MutationObserver === 'undefined') return () => {};

      const observer = new MutationObserver(onChange);
      // showing another canvas changes what is drawn without touching the DOM
      const unsubscribeCanvases = useCanvasesStore.subscribe((state) => state.activeCanvasId, onChange);

      observer.observe(root, { childList: true, subtree: true });

      return () => {
        observer.disconnect();
        unsubscribeCanvases();
      };
    },
    [enabled],
  );

  return useSyncExternalStore(subscribe, () => enabled && hasCanvasDrawing());
};

export default useCanvasHasDrawing;
