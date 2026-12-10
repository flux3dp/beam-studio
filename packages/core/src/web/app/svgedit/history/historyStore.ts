import { create } from 'zustand';

interface HistoryState {
  canRedo: boolean;
  canUndo: boolean;
}

/**
 * Whether the canvas undo stack has a step to undo or redo, kept up to date by UndoManager so the
 * Undo/Redo buttons can show a disabled state.
 */
export const useHistoryStore = create<HistoryState>(() => ({ canRedo: false, canUndo: false }));
