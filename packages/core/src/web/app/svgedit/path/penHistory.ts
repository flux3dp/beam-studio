import { create } from 'zustand';

import { useHistoryStore } from '@core/app/svgedit/history/historyStore';

interface PenHistory {
  canRedo: boolean;
  canUndo: boolean;
  redo: () => void;
  undo: () => void;
}

// Separate from the document revision. A draft can own Undo even when no more
// anchors may be removed, protecting the previous committed drawing.
export const usePenHistory = create<{ draft: null | PenHistory }>(() => ({ draft: null }));

export const useDrawingHistory = () => {
  const draft = usePenHistory((state) => state.draft);
  const canUndo = useHistoryStore((state) => state.canUndo);
  const canRedo = useHistoryStore((state) => state.canRedo);

  return draft ?? { canRedo, canUndo };
};
