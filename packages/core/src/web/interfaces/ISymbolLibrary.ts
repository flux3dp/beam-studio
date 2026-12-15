/** An entry of the symbol library list (docs/prd/symbol.md §5.9) */
export interface SymbolLibraryEntry {
  id: string;
  name: string;
  thumbnail: string;
  updatedAt: number;
}

/** What is written to the library: the symbol file content (§6.3) and what the list shows */
export interface SymbolLibraryItem {
  content: string;
  id: string;
  name: string;
  thumbnail: string;
}

/**
 * The symbol library of the user, kept apart from `storage` so resetting Beam Studio leaves it.
 * Desktop: one symbol file per symbol under userData; web: IndexedDB.
 */
export interface ISymbolLibrary {
  /** the symbol file content of `id`, or null when it is not in the library */
  get(id: string): Promise<null | string>;
  list(): Promise<SymbolLibraryEntry[]>;
  put(item: SymbolLibraryItem): Promise<void>;
  remove(id: string): Promise<void>;
  rename(id: string, name: string): Promise<void>;
  /** calls `onChange` when the library changes, in this tab or another; returns the unsubscribe */
  subscribe(onChange: () => void): () => void;
}
