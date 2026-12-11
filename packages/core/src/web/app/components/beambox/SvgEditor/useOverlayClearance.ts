import type { RefObject } from 'react';
import { useLayoutEffect } from 'react';

import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { getCanvasViewport } from '@core/app/svgedit/workarea';

/**
 * How far to scroll so that `start`–`end` lies inside `low`–`high`: 0 when it already does. A range
 * longer than the space cannot fit: it is scrolled only as far as it takes to bring its centre in.
 */
export const scrollToReveal = (start: number, end: number, low: number, high: number): number => {
  if (high <= low) return 0;

  if (end - start > high - low) {
    const center = (start + end) / 2;

    return center - Math.max(low, Math.min(center, high));
  }

  return Math.min(0, start - low) + Math.max(0, end - high);
};

/**
 * Keeps the selection in view when the overlays along the bottom of the canvas (the layer colour
 * pill, Estimate time and the zoom control, the phone's preview bar) take more of it — the pill
 * moving onto a row of its own, the preview photo caption appearing — or the canvas gets smaller.
 * @param overlaysRef the element holding those overlays
 */
const useOverlayClearance = (overlaysRef: RefObject<HTMLDivElement | null>, isRendered: boolean): void => {
  useLayoutEffect(() => {
    const overlays = overlaysRef.current;
    const container = document.getElementById('workarea-container');
    const area = document.getElementById('workarea');

    if (!isRendered || !overlays || !container || !area || typeof ResizeObserver === 'undefined') return;

    let previous: ReturnType<typeof getCanvasViewport> | undefined;
    const update = () => {
      if (!container.clientWidth) return;

      const viewport = getCanvasViewport(container);
      const selected = useSelectedElementStore.getState().selectedElement;

      if (
        selected &&
        area.getAttribute('role') === 'main' &&
        previous &&
        previous.top === viewport.top &&
        (viewport.right < previous.right || viewport.bottom < previous.bottom)
      ) {
        const rect = selected.getBoundingClientRect();

        area.scrollLeft += scrollToReveal(rect.left, rect.right, viewport.left, viewport.right);
        area.scrollTop += scrollToReveal(rect.top, rect.bottom, viewport.top, viewport.bottom);
      }

      previous = viewport;
    };
    // the overlays sit at the bottom and grow upwards: any change of their height moves a top edge
    const observer = new ResizeObserver(update);

    observer.observe(container);
    observer.observe(overlays);
    update();

    return () => observer.disconnect();
  }, [overlaysRef, isRendered]);
};

export default useOverlayClearance;
