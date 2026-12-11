import type React from 'react';
import { useLayoutEffect, useState } from 'react';

/** the canvas area the rail sits in (SvgEditor) */
const CANVAS_ID = 'workarea-container';
const EDGE = 16;
// below Camera Preview's floating bar (top 40 + 36), so the rail never covers its End Preview
const TOP_CLEARANCE = 88;
// above the zoom controls and the time estimate in the canvas's lower right corner
const BOTTOM_CLEARANCE = 72;

/**
 * Where the rail goes: at the right edge of the canvas area, left of the right panel, below the
 * preview bar and above the zoom controls, so it never covers the left of the canvas where the
 * example lands and the user edits. Follows the canvas as panels and the window resize. CSS
 * variables for `.rail` / `.resume`; undefined until the canvas is measured (the stylesheet's own
 * fallback position then applies).
 */
const useCanvasAnchor = (isActive: boolean): React.CSSProperties | undefined => {
  const [rect, setRect] = useState<DOMRect | null>(null);

  useLayoutEffect(() => {
    if (!isActive) return undefined;

    const canvas = document.getElementById(CANVAS_ID);
    const measure = () => {
      const next = canvas?.getBoundingClientRect();

      setRect(next && next.width > 0 && next.height > 0 ? next : null);
    };
    const observer = typeof ResizeObserver === 'undefined' || !canvas ? null : new ResizeObserver(measure);

    measure();
    observer?.observe(canvas!);
    window.addEventListener('resize', measure);

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [isActive]);

  if (!rect) return undefined;

  return {
    '--rail-max-height': `${Math.max(240, Math.round(rect.height - TOP_CLEARANCE - BOTTOM_CLEARANCE))}px`,
    '--rail-right': `${Math.round(window.innerWidth - rect.right + EDGE)}px`,
    '--rail-top': `${Math.round(rect.top + TOP_CLEARANCE)}px`,
  } as React.CSSProperties;
};

export default useCanvasAnchor;
