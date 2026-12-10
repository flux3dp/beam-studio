import type React from 'react';

export interface PointerFocusGuard {
  onFocus: (e: React.FocusEvent<HTMLElement>) => void;
  onPointerDownCapture: () => void;
  onPointerUpCapture: () => void;
}

// a touch tap focuses on the compatibility mousedown, which comes after pointerup, in a later task
const POINTER_FOCUS_WINDOW_MS = 1000;

/**
 * For a drawing surface that is a keyboard stop (tabIndex 0): a mouse or touch press must not leave
 * focus on it. Before the surface was focusable, a press there sent focus to the page; keeping it on
 * the surface instead would let a later key press draw a focus ring that pointer users never saw.
 * So a focus that arrives with a pointer press is handed straight back, as before.
 */
export const createPointerFocusGuard = (now: () => number = () => performance.now()): PointerFocusGuard => {
  let lastPointerAt = Number.NEGATIVE_INFINITY;
  const markPointer = () => {
    lastPointerAt = now();
  };

  return {
    onFocus: (e) => {
      if (e.target !== e.currentTarget) return;

      if (now() - lastPointerAt < POINTER_FOCUS_WINDOW_MS) e.currentTarget.blur();
    },
    onPointerDownCapture: markPointer,
    onPointerUpCapture: markPointer,
  };
};
