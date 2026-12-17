/**
 * Row pictures of the Canvases pane, rendered on demand and off the interaction path
 * (docs/prd/multi-canvas.md, "Performance and packaging"):
 *
 * - an edit only marks canvases stale (the active one; all of them when the canvases change);
 * - 200 ms after the last change, the stale canvases whose rows are on screen render one at a time,
 *   the active one first, each in an idle slot, so typing and dragging never wait for a picture;
 * - rows that are scrolled away or in a hidden pane render nothing until they show again;
 * - a result for a replaced document is dropped, and object URLs are revoked when a picture is
 *   replaced, evicted (more than 32 kept) or its document closes.
 *
 * Pictures are memory only: nothing is cached across documents or written to the file.
 */
import { create } from 'zustand';

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { subscribeDocumentSignals } from '@core/helpers/browserCopies/signals';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';

import { renderCanvasThumbnail } from './renderCanvasThumbnail';

export type CanvasThumbnailStatus = 'empty' | 'failed' | 'loading' | 'ready';

export interface CanvasThumbnail {
  status: CanvasThumbnailStatus;
  url: null | string;
}

export const useCanvasThumbnailStore = create<{ thumbnails: Record<string, CanvasThumbnail> }>(() => ({
  thumbnails: {},
}));

export const THUMBNAIL_DEBOUNCE_MS = 200;

const MAX_KEPT_PICTURES = 32;

const stale = new Set<string>();
const visibleRows = new Map<string, number>();
let timer: null | ReturnType<typeof setTimeout> = null;
let isRunning = false;
let generation = 0;
let documentRoot: Element | null = null;
let isStarted = false;
/** Milliseconds of the last renders, newest last, for measurement (getThumbnailTimings) */
const timings: number[] = [];

const setThumbnail = (canvasId: string, thumbnail: CanvasThumbnail | null): void => {
  const { thumbnails } = useCanvasThumbnailStore.getState();
  const previous = thumbnails[canvasId];

  if (previous?.url && previous.url !== thumbnail?.url) URL.revokeObjectURL(previous.url);

  const next = { ...thumbnails };

  if (thumbnail) next[canvasId] = thumbnail;
  else delete next[canvasId];

  useCanvasThumbnailStore.setState({ thumbnails: next });
};

/** A new document was opened in this tab: forget every picture of the old one */
const checkDocument = (replaced = false): void => {
  const root = document.getElementById('svgcontent');

  if (!replaced && root === documentRoot) return;

  documentRoot = root;
  generation += 1;
  stale.clear();
  Object.keys(useCanvasThumbnailStore.getState().thumbnails).forEach((id) => setThumbnail(id, null));
  useCanvasesStore.getState().canvases.forEach(({ id }) => stale.add(id));
};

const waitForIdle = (): Promise<void> =>
  new Promise((resolve) => {
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(() => resolve(), { timeout: 500 });
    else setTimeout(resolve, 0);
  });

const pickNext = (): null | string => {
  const { activeCanvasId, canvases } = useCanvasesStore.getState();
  const candidates = canvases.map(({ id }) => id).filter((id) => stale.has(id) && (visibleRows.get(id) ?? 0) > 0);

  return candidates.includes(activeCanvasId) ? activeCanvasId : (candidates[0] ?? null);
};

/** Drop the pictures of rows that are off screen once more than MAX_KEPT_PICTURES are kept */
const evict = (): void => {
  const { thumbnails } = useCanvasThumbnailStore.getState();
  const kept = Object.entries(thumbnails).filter(([, { url }]) => url);

  if (kept.length <= MAX_KEPT_PICTURES) return;

  kept
    .filter(([id]) => !(visibleRows.get(id) ?? 0))
    .slice(0, kept.length - MAX_KEPT_PICTURES)
    .forEach(([id]) => {
      setThumbnail(id, null);
      stale.add(id);
    });
};

const run = async (): Promise<void> => {
  timer = null;

  if (isRunning) return;

  isRunning = true;

  try {
    checkDocument();

    for (let canvasId = pickNext(); canvasId; canvasId = pickNext()) {
      const startGeneration = generation;

      stale.delete(canvasId);
      await waitForIdle();

      // the canvas or the document may be gone by now
      if (startGeneration !== generation || !useCanvasesStore.getState().canvases.some(({ id }) => id === canvasId)) {
        continue;
      }

      const start = performance.now();
      let thumbnail: CanvasThumbnail;

      try {
        const url = await renderCanvasThumbnail(canvasId);

        thumbnail = url ? { status: 'ready', url } : { status: 'empty', url: null };
      } catch (error) {
        console.warn('Failed to render canvas thumbnail', error);
        thumbnail = { status: 'failed', url: null };
      }

      timings.push(performance.now() - start);

      if (timings.length > 50) timings.shift();

      // A delete can land while the SVG is decoding. Never revive a removed canvas's picture.
      if (startGeneration !== generation || !useCanvasesStore.getState().canvases.some(({ id }) => id === canvasId)) {
        if (thumbnail.url) URL.revokeObjectURL(thumbnail.url);

        continue;
      }

      setThumbnail(canvasId, thumbnail);
      evict();
    }
  } finally {
    isRunning = false;
  }

  // something went stale while the last picture rendered
  if (pickNext()) schedule();
};

const schedule = (): void => {
  if (timer) clearTimeout(timer);

  timer = setTimeout(run, THUMBNAIL_DEBOUNCE_MS);
};

/** Mark canvases' pictures stale (the active canvas by default) and render them after the debounce */
export const invalidateCanvasThumbnails = (canvasIds?: string[]): void => {
  (canvasIds ?? [useCanvasesStore.getState().activeCanvasId]).forEach((id) => stale.add(id));
  schedule();
};

/** A row reports whether it is on screen; only rows on screen get pictures */
export const setCanvasRowVisible = (canvasId: string, isVisible: boolean): void => {
  const count = Math.max(0, (visibleRows.get(canvasId) ?? 0) + (isVisible ? 1 : -1));

  if (count) visibleRows.set(canvasId, count);
  else visibleRows.delete(canvasId);

  if (isVisible) {
    const picture = useCanvasThumbnailStore.getState().thumbnails[canvasId];

    if (!picture || (count === 1 && picture.status === 'failed')) stale.add(canvasId);

    if (stale.has(canvasId)) schedule();
  }
};

/** Per canvas, its layers and their eyes: what changes when layers move between canvases */
const getMembership = (): Map<string, string> => {
  const membership = new Map<string, string>();

  layerManager.getDocumentLayers().forEach((layer) => {
    const canvasId = layerManager.getLayerCanvasId(layer.getGroup());

    membership.set(canvasId, `${membership.get(canvasId) ?? ''}|${layer.getName()}:${layer.isVisible() ? 1 : 0}`);
  });

  return membership;
};

let lastMembership = new Map<string, string>();

/** Start following edits; called by the first mounted list. Safe to call again. */
export const startCanvasThumbnails = (): void => {
  if (isStarted) return;

  isStarted = true;
  lastMembership = getMembership();
  subscribeDocumentSignals((signal) => {
    if (signal.type !== 'replaced') return;

    // File > New and some loads reuse the SVG root and canvas IDs.
    checkDocument(true);
    schedule();
  });
  // Changing the bed dimensions or origin changes the framing of every picture.
  eventEmitterFactory.createEventEmitter('canvas').on('canvas-change', () => {
    invalidateCanvasThumbnails(useCanvasesStore.getState().canvases.map(({ id }) => id));
  });
  // an edit, undo or redo is on the active canvas (undo and redo show the canvas they affect
  // first); a step that moves, adds or removes layers also changes another canvas's layer list
  // (checked once the step has settled: undo and redo resync the layers after the history changes)
  useHistoryStore.subscribe(() =>
    queueMicrotask(() => {
      const membership = getMembership();
      const changed = [...new Set([...membership.keys(), ...lastMembership.keys()])].filter(
        (id) => membership.get(id) !== lastMembership.get(id),
      );

      lastMembership = membership;
      invalidateCanvasThumbnails([useCanvasesStore.getState().activeCanvasId, ...changed]);
    }),
  );
  // a renamed or reordered canvas keeps its picture; a new one gets one, a removed one loses it.
  // Layers that moved are left to the check above: moving them also shows the target canvas, which
  // comes here first, and taking the new layer lists as known would hide the move from that check
  useCanvasesStore.subscribe((state, previous) => {
    if (state.canvases === previous.canvases) return;

    const ids = new Set(state.canvases.map(({ id }) => id));
    const previousIds = new Set(previous.canvases.map(({ id }) => id));

    Object.keys(useCanvasThumbnailStore.getState().thumbnails)
      .filter((id) => !ids.has(id))
      .forEach((id) => setThumbnail(id, null));
    invalidateCanvasThumbnails([...ids].filter((id) => !previousIds.has(id)));
  });
};

/** Durations of the recent renders in ms, newest last */
export const getThumbnailTimings = (): number[] => [...timings];
