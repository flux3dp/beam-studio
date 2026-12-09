import { create } from 'zustand';

/** What the UI needs to know about the symbol being edited (docs/prd/symbol.md §5.6) */
export interface SymbolEditInfo {
  defId: string;
  name: string;
}

interface SymbolEditState {
  info: null | SymbolEditInfo;
}

export const useSymbolEditStore = create<SymbolEditState>(() => ({ info: null }));

export const isSymbolEditing = (): boolean => useSymbolEditStore.getState().info !== null;

export const useIsSymbolEditing = (): boolean => useSymbolEditStore((state) => state.info !== null);
