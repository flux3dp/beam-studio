import type { RefObject } from 'react';
import { useEffect } from 'react';

type Rect = Pick<DOMRect, 'bottom' | 'left' | 'right' | 'top'>;

const GAP = 8;

/**
 * Room the bottom-right controls must leave for the DPI readout at the bottom left.
 * - reserve: px from the editor's left edge to 8px past the DPI text, kept free in the row layout
 * - lift: extra px under the Estimate time button in the stacked layout, so that when it is
 *   horizontally over the DPI text it sits 8px above the higher of the DPI text and the active pill
 */
export const getDpiClearance = ({
  active,
  container,
  dpi,
  isColumn,
  time,
}: {
  active?: null | Rect;
  container: Rect;
  dpi?: null | Rect;
  isColumn: boolean;
  time?: null | Rect;
}): { lift: number; reserve: number } => {
  if (!dpi) return { lift: 0, reserve: 0 };

  const reserve = Math.ceil(dpi.right - container.left + GAP);

  if (!isColumn || !time || !active) return { lift: 0, reserve };

  const overlaps = time.left < dpi.right + GAP && time.right > dpi.left - GAP;

  return { lift: overlaps ? Math.max(0, Math.ceil(active.top - dpi.top)) : 0, reserve };
};

/**
 * Keeps the CSS variables --dpi-reserve and --time-lift on the bottom-right element up to date
 */
const useDpiClearance = (
  bottomRightRef: RefObject<HTMLDivElement | null>,
  controlsRef: RefObject<HTMLDivElement | null>,
  dpiWrapperRef: RefObject<HTMLDivElement | null>,
  isRendered: boolean,
): void => {
  useEffect(() => {
    if (!isRendered) return undefined;

    const bottomRight = bottomRightRef.current;
    const controls = controlsRef.current;
    const dpiWrapper = dpiWrapperRef.current;

    if (!bottomRight || !controls || typeof ResizeObserver === 'undefined') return undefined;

    const update = () => {
      const dpi = dpiWrapper?.firstElementChild;
      const { lift, reserve } = getDpiClearance({
        active: controls.lastElementChild?.getBoundingClientRect(),
        container: bottomRight.getBoundingClientRect(),
        dpi: dpi?.getBoundingClientRect(),
        isColumn: getComputedStyle(controls).flexDirection === 'column',
        time: controls.firstElementChild?.getBoundingClientRect(),
      });

      bottomRight.style.setProperty('--dpi-reserve', `${reserve}px`);
      bottomRight.style.setProperty('--time-lift', `${lift}px`);
    };

    const resizeObserver = new ResizeObserver(update);
    const observeDpi = () => {
      if (dpiWrapper?.firstElementChild) resizeObserver.observe(dpiWrapper.firstElementChild);
    };

    resizeObserver.observe(bottomRight);
    resizeObserver.observe(controls);
    [...controls.children].forEach((child) => resizeObserver.observe(child));
    observeDpi();

    // the DPI readout appears and disappears with the layer module
    const mutationObserver = new MutationObserver(() => {
      observeDpi();
      update();
    });

    if (dpiWrapper) mutationObserver.observe(dpiWrapper, { childList: true });

    update();

    return () => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, [bottomRightRef, controlsRef, dpiWrapperRef, isRendered]);
};

export default useDpiClearance;
