import type { RefObject } from 'react';
import { useEffect, useState } from 'react';

export interface ScrollEdges {
  /** More content below the visible part. */
  bottom: boolean;
  /** More content above the visible part. */
  top: boolean;
}

export const getScrollEdges = ({ clientHeight, scrollHeight, scrollTop }: HTMLElement): ScrollEdges => ({
  bottom: scrollHeight - clientHeight - scrollTop > 1,
  top: scrollTop > 1,
});

/**
 * Which edges of a vertically scrolling element have content beyond them. Re-evaluated on scroll, when
 * the element or any of its children resizes (window resize, zoom, mode changes) and when children are
 * added or removed (e.g. Pass Through appearing).
 */
const useScrollEdges = (ref: RefObject<HTMLElement | null>): ScrollEdges => {
  const [edges, setEdges] = useState<ScrollEdges>({ bottom: false, top: false });

  useEffect(() => {
    const element = ref.current;

    if (!element) return undefined;

    const update = () => {
      const next = getScrollEdges(element);

      setEdges((prev) => (prev.top === next.top && prev.bottom === next.bottom ? prev : next));
    };
    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    const observeAll = () => {
      if (!resizeObserver) return;

      resizeObserver.disconnect();
      resizeObserver.observe(element);
      Array.from(element.children).forEach((child) => resizeObserver.observe(child));
    };
    const mutationObserver =
      typeof MutationObserver === 'undefined'
        ? null
        : new MutationObserver(() => {
            observeAll();
            update();
          });

    observeAll();
    mutationObserver?.observe(element, { childList: true });
    element.addEventListener('scroll', update, { passive: true });
    update();

    return () => {
      element.removeEventListener('scroll', update);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
    };
  }, [ref]);

  return edges;
};

export default useScrollEdges;
