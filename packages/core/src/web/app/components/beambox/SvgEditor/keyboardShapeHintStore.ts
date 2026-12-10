import { create } from 'zustand';

/**
 * Whether the keyboard shape hint is drawn on the canvas. While it is, the fresh-document hint
 * (EmptyCanvasHint) steps aside: the two would overlap, and on keyboard focus the M / C / Enter line
 * is the one the user can act on.
 */
export const useKeyboardShapeHintStore = create<{ isShown: boolean }>(() => ({ isShown: false }));
