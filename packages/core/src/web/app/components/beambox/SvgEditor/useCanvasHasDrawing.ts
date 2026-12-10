import { useCallback, useSyncExternalStore } from 'react';

import { CanvasElements } from '@core/app/constants/canvasElements';

/**
 * Anything drawn on the 2D canvas: an element in a layer (the document, or a preview a dialog draws
 * into it before it is committed, such as the material test, array or offset preview) or a camera
 * preview photo under the document. A layer's own `title` and `filter` do not count.
 */
const DRAWING_SELECTOR = [
  `#svgcontent g.layer > ${CanvasElements.defElems.map((tag) => `:not(${tag})`).join('')}`,
  '#previewSvg image',
].join(', ');

export const hasCanvasDrawing = (): boolean => document.querySelector(DRAWING_SELECTOR) !== null;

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

      observer.observe(root, { childList: true, subtree: true });

      return () => observer.disconnect();
    },
    [enabled],
  );

  return useSyncExternalStore(subscribe, () => enabled && hasCanvasDrawing());
};

export default useCanvasHasDrawing;
