import { create } from 'zustand';

import { normalizeQuery } from './rows';

/**
 * The object list's own view state, per editor document (and later per canvas): what the user typed,
 * opened, focused and anchored. It survives closing and reopening the list in the same scope and is
 * cleared when the document is replaced. The selection itself always comes from the editor.
 */
interface ObjectListViewState {
  /** Where a Shift range starts: the last plainly clicked or toggled object */
  anchorKey: null | string;
  /** Layers opened outside a search */
  expanded: ReadonlySet<string>;
  focusKey: null | string;
  /** Whether the layers to start with (current and selected) were opened in this scope */
  isInitialized: boolean;
  query: string;
  /** The list's scroll position before a search started, restored when it is cleared */
  savedScrollTop: null | number;
  scope: null | string;
  /** Layers closed during the current search */
  searchCollapsed: ReadonlySet<string>;
}

interface ObjectListViewActions {
  /** Start over for a new document or canvas */
  enterScope: (scope: string) => void;
  /** Open layers (a reveal or the first opening); keeps every layer already open */
  expand: (layerKeys: Iterable<string>) => void;
  markInitialized: () => void;
  setAnchorKey: (key: null | string) => void;
  setFocusKey: (key: null | string) => void;
  /** Change the search; the scroll position before a search starts is kept to restore when it is cleared */
  setQuery: (query: string, scrollTop?: number) => void;
  /** The scroll position kept by the search, once: the list restores it after the query is cleared */
  takeSavedScrollTop: () => null | number;
  /** Open or close one layer, in the search's own disclosure while searching */
  toggleLayer: (layerKey: string, isExpanded?: boolean) => void;
}

const initialState: ObjectListViewState = {
  anchorKey: null,
  expanded: new Set(),
  focusKey: null,
  isInitialized: false,
  query: '',
  savedScrollTop: null,
  scope: null,
  searchCollapsed: new Set(),
};

const toggled = (set: ReadonlySet<string>, key: string, isIn: boolean): ReadonlySet<string> => {
  if (set.has(key) === isIn) return set;

  const next = new Set(set);

  if (isIn) next.add(key);
  else next.delete(key);

  return next;
};

export const useObjectListStore = create<ObjectListViewActions & ObjectListViewState>((set, get) => ({
  ...initialState,
  enterScope: (scope) => {
    if (get().scope === scope) return;

    set({ ...initialState, scope });
  },
  expand: (layerKeys) => {
    const { expanded } = get();
    const missing = [...layerKeys].filter((key) => !expanded.has(key));

    if (missing.length > 0) set({ expanded: new Set([...expanded, ...missing]) });
  },
  markInitialized: () => set({ isInitialized: true }),
  setAnchorKey: (anchorKey) => set({ anchorKey }),
  setFocusKey: (focusKey) => set({ focusKey }),
  setQuery: (query, scrollTop) => {
    const { query: previous, savedScrollTop } = get();
    const isStarting = !previous.trim() && Boolean(query.trim());
    const changed = normalizeQuery(previous) !== normalizeQuery(query);

    set({
      query,
      savedScrollTop: isStarting ? (scrollTop ?? 0) : savedScrollTop,
      // a new search opens every layer with matches again
      searchCollapsed: changed ? new Set() : get().searchCollapsed,
    });
  },
  takeSavedScrollTop: () => {
    const { savedScrollTop } = get();

    if (savedScrollTop !== null) set({ savedScrollTop: null });

    return savedScrollTop;
  },
  toggleLayer: (layerKey, isExpanded) => {
    const { expanded, query, searchCollapsed } = get();

    if (query.trim()) {
      const isOpen = isExpanded ?? searchCollapsed.has(layerKey);

      set({ searchCollapsed: toggled(searchCollapsed, layerKey, !isOpen) });
    } else {
      const isOpen = isExpanded ?? !expanded.has(layerKey);

      set({ expanded: toggled(expanded, layerKey, isOpen) });
    }
  },
}));
