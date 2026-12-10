import { create } from 'zustand';

import type { DraftMeta, RecentMeta, Retention } from './types';

/**
 * - `idle`: nothing asked yet; `loading`: reading the database; `ready`: lists are current;
 * - `unavailable`: no usable IndexedDB (blocked, private mode, failed probe); `error`: a read failed.
 */
export type LoadStatus = 'error' | 'idle' | 'loading' | 'ready' | 'unavailable';

/** The open document's checkpoint state, for the editor's status */
export type WriteState = 'failed' | 'idle' | 'kept' | 'oversize' | 'quota' | 'writing';

export interface BrowserCopiesState {
  /** An undecided user made a committed change or opened an eligible file in the editor */
  askRetention: boolean;
  clearGeneration: number;
  /** The draft the open document writes to, once it has one */
  currentDraftId: null | string;
  drafts: DraftMeta[];
  /** The open document has unsaved changes (web editor) */
  isDocumentDirty: boolean;
  /** Last committed checkpoint of the open document */
  lastKeptAt: null | number;
  /** Draft ids that a live editor (another tab, or this one) is writing */
  liveDraftIds: string[];
  recents: RecentMeta[];
  retention: null | Retention;
  status: LoadStatus;
  /** Later: no unsolicited recovery offer for the rest of this visit */
  suggestionDismissed: boolean;
  writeState: WriteState;
}

export const getInitialBrowserCopiesState = (): BrowserCopiesState => ({
  askRetention: false,
  clearGeneration: 0,
  currentDraftId: null,
  drafts: [],
  isDocumentDirty: false,
  lastKeptAt: null,
  liveDraftIds: [],
  recents: [],
  retention: null,
  status: 'idle',
  suggestionDismissed: false,
  writeState: 'idle',
});

export const useBrowserCopiesStore = create<BrowserCopiesState>(getInitialBrowserCopiesState);
