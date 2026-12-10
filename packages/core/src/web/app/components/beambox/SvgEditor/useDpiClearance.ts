import type { RefObject } from 'react';
import { useLayoutEffect } from 'react';

import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { getCanvasViewport } from '@core/app/svgedit/workarea';

/** The readouts container has already excluded both outside margins. Its children size to max-content. */
export const getDpiBottom = (
  availableWidth: number,
  dpi: Pick<DOMRect, 'height' | 'width'>,
  groupWidth: number,
  activeHeight: number,
) => (dpi.width + 8 + groupWidth > availableWidth ? 0 : (activeHeight - dpi.height) / 2);

const scrollToReveal = (start: number, end: number, low: number, high: number) => {
  if (high <= low) return 0;

  if (end - start > high - low) {
    const center = (start + end) / 2;

    return center - Math.max(low, Math.min(center, high));
  }

  return Math.min(0, start - low) + Math.max(0, end - high);
};

const useDpiClearance = (
  readoutsRef: RefObject<HTMLDivElement | null>,
  controlsRef: RefObject<HTMLDivElement | null>,
  dpiRef: RefObject<HTMLDivElement | null>,
  isRendered: boolean,
): void => {
  useLayoutEffect(() => {
    const readouts = readoutsRef.current;
    const group = controlsRef.current;
    const dpi = dpiRef.current;
    const container = document.getElementById('workarea-container');
    const area = document.getElementById('workarea');

    if (!isRendered || !readouts || !group || !dpi || !container || !area || typeof ResizeObserver === 'undefined') {
      return;
    }

    let previous: ReturnType<typeof getCanvasViewport> | undefined;
    const activeRow = group.querySelector('[data-canvas-control-row]');
    const update = () => {
      if (!container.clientWidth) return;

      const bottom = getDpiBottom(
        readouts.clientWidth,
        dpi.getBoundingClientRect(),
        group.getBoundingClientRect().width,
        activeRow?.getBoundingClientRect().height ?? 0,
      );
      const offset = `${bottom}px`;

      if (dpi.style.getPropertyValue('--dpi-bottom') !== offset) dpi.style.setProperty('--dpi-bottom', offset);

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

    const observer = new ResizeObserver(update);

    observer.observe(container);
    observer.observe(readouts.parentElement!);
    observer.observe(readouts);
    observer.observe(group);
    observer.observe(dpi);

    if (activeRow) observer.observe(activeRow);

    update();

    return () => observer.disconnect();
  }, [readoutsRef, controlsRef, dpiRef, isRendered]);
};

export default useDpiClearance;
