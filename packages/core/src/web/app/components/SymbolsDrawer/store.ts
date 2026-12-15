import { create } from 'zustand';

export type SymbolsDrawerTab = 'file' | 'library';

interface SymbolsDrawerState {
  tab: SymbolsDrawerTab;
}

export const useSymbolsDrawerStore = create<SymbolsDrawerState>(() => ({ tab: 'file' }));
