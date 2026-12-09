import { renameSymbolFile } from '@core/app/svgedit/symbolDef/library/symbolFile';
import type { ISymbolLibrary, SymbolLibraryEntry, SymbolLibraryItem } from '@core/interfaces/ISymbolLibrary';

/**
 * Placeholder until the IndexedDB library of the web app (docs/prd/symbol.md §8, PR 5): kept in
 * memory, so it is lost on reload.
 */
const items = new Map<string, SymbolLibraryItem & { updatedAt: number }>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

const symbolLibrary: ISymbolLibrary = {
  get: async (id) => items.get(id)?.content ?? null,
  list: async (): Promise<SymbolLibraryEntry[]> =>
    Array.from(items.values()).map(({ id, name, thumbnail, updatedAt }) => ({ id, name, thumbnail, updatedAt })),
  put: async (item) => {
    items.set(item.id, { ...item, updatedAt: Date.now() });
    notify();
  },
  remove: async (id) => {
    items.delete(id);
    notify();
  },
  rename: async (id, name) => {
    const item = items.get(id);

    if (!item) return;

    items.set(id, { ...item, content: renameSymbolFile(item.content, name), name, updatedAt: Date.now() });
    notify();
  },
  subscribe: (onChange) => {
    listeners.add(onChange);

    return () => listeners.delete(onChange);
  },
};

export default symbolLibrary;
