import type { RefObject } from 'react';
import { useLayoutEffect } from 'react';

const useToastAnchor = (bar: RefObject<HTMLElement | null>): void => {
  useLayoutEffect(() => {
    const node = bar.current;

    if (!node) return undefined;

    const rootStyle = document.documentElement.style;
    const measure = () => rootStyle.setProperty('--toast-top-anchor', `${node.getBoundingClientRect().bottom}px`);
    let frame = 0;
    const scheduleMeasure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };

    measure();

    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(scheduleMeasure);

    observer?.observe(node);

    // The Windows title bar can move the editor without resizing the editor bar itself.
    if (window.titlebar?.titlebarElement) observer?.observe(window.titlebar.titlebarElement);

    const viewport = window.visualViewport;

    window.addEventListener('resize', scheduleMeasure);
    viewport?.addEventListener('resize', scheduleMeasure);
    document.addEventListener('fullscreenchange', scheduleMeasure);

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', scheduleMeasure);
      viewport?.removeEventListener('resize', scheduleMeasure);
      document.removeEventListener('fullscreenchange', scheduleMeasure);
      cancelAnimationFrame(frame);
      rootStyle.removeProperty('--toast-top-anchor');
    };
  }, [bar]);
};

export default useToastAnchor;
