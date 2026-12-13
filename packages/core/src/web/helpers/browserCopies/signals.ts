/**
 * What the editor tells the browser-copy writer about the open document (web only). Deliberately
 * free of imports: the editor's core modules (currentFileManager, the scene readers, the dirty-flag
 * dispatch in auto-save-helper) call it, and it must not pull the writer and its storage into them.
 *
 * - `dirty`: a committed change made the document dirty (true), or it became clean (false). A clean
 *   event can come from a load, so it is never evidence to promote or erase a draft.
 * - `replaced`: another document took the editor's place (File > New, an open, an example, a cloud
 *   file). It bumps the document generation, which async work compares before publishing.
 * - `resumed`: the outermost scene reader returned. A pending checkpoint may have missed its timer.
 *
 * Capture is paused while a scene reader replaces the canvas: a checkpoint that started or ends
 * during a load would describe half of two documents.
 */
export type DocumentSignal =
  | { dirty: boolean; type: 'dirty' }
  | { discarded: boolean; type: 'replaced' }
  | { type: 'resumed' };

type Listener = (signal: DocumentSignal) => void;

const listeners = new Set<Listener>();
let generation = 0;
let pauseDepth = 0;
let pauseEpoch = 0;
// Set by an explicit Don't Save; a replacement that completes while it is set retires the draft
let discardIntent = false;

const emit = (signal: DocumentSignal): void => {
  listeners.forEach((listener) => {
    try {
      listener(signal);
    } catch (error) {
      console.error('Browser copies: a document listener failed', error);
    }
  });
};

export const subscribeDocumentSignals = (listener: Listener): (() => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

export const getDocumentGeneration = (): number => generation;

export const notifyDirtyChange = (dirty: boolean): void => {
  if (isCapturePaused()) return;

  // carrying on with the old document makes an earlier Don't Save stale
  if (dirty) discardIntent = false;

  emit({ dirty, type: 'dirty' });
};

export const notifyDocumentReplaced = (): void => {
  const discarded = discardIntent;

  discardIntent = false;
  generation += 1;
  emit({ discarded, type: 'replaced' });
};

/** The user answered Don't Save to the unsaved-changes question */
export const markDiscardIntent = (): void => {
  discardIntent = true;
};

/** The replacement the Don't Save was for did not happen (cancelled or failed load) */
export const cancelDiscardIntent = (): void => {
  discardIntent = false;
};

/**
 * Pause capture until the returned function is called (idempotent). Pauses nest; every pause also
 * moves the epoch on, so a checkpoint that was serializing when a load began can tell afterwards.
 */
export const pauseCapture = (): (() => void) => {
  let isResumed = false;

  pauseDepth += 1;
  pauseEpoch += 1;

  return () => {
    if (isResumed) return;

    isResumed = true;
    pauseDepth = Math.max(0, pauseDepth - 1);

    if (pauseDepth === 0) emit({ type: 'resumed' });
  };
};

export const isCapturePaused = (): boolean => pauseDepth > 0;

export const getCaptureEpoch = (): number => pauseEpoch;
