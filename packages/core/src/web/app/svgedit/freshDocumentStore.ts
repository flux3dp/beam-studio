import { create } from 'zustand';

/**
 * Whether the current editor document is a fresh, untouched blank drawing (it drives the empty
 * canvas hint). Per renderer, so each Electron tab has its own.
 *
 * The first document of an editor starts fresh; File > New makes the new one fresh again. The
 * first committed edit, import, file or example open, naming (save, tab rename) or a file being
 * opened into this tab retires it, and only a new document brings it back: Undo, deleting
 * everything or the dirty flag clearing never do.
 */
export const useFreshDocumentStore = create<{ isFresh: boolean }>(() => ({ isFresh: true }));

export const isFreshDocument = (): boolean => useFreshDocumentStore.getState().isFresh;

export const markFreshDocument = (): void => {
  if (!isFreshDocument()) useFreshDocumentStore.setState({ isFresh: true });
};

export const retireFreshDocument = (): void => {
  if (isFreshDocument()) useFreshDocumentStore.setState({ isFresh: false });
};
