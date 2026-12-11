import { create } from 'zustand';

import { getExampleFileUrl } from '@core/helpers/menubar/exampleFiles';
import { getExamples } from '@core/helpers/menubar/exampleList';

import { readBundledAsset, sha256Hex } from './assets';
import type { ThumbnailImages } from './renderExampleThumbnail';
import { renderExampleThumbnail, THUMBNAIL_RENDER_VERSION } from './renderExampleThumbnail';
import type { CachedThumbnail } from './thumbnailCache';
import { getThumbnailCache, MAX_THUMBNAIL_RECORD_BYTES } from './thumbnailCache';
import type { CatalogEntry } from './types';

/**
 * The picture of a machine example on its card and in its detail. Absent until a card asks;
 * `loading` while it is read or drawn; `ready` with object urls of both sizes; `failed` when the
 * file could not be read (offline web, nothing cached yet) or drawn.
 */
export type ExampleThumbnailState =
  | { card: string; detail: string; status: 'ready' }
  | { status: 'failed' }
  | { status: 'loading' };

interface ExampleThumbnailStore {
  /** By example path, e.g. `examples/badge.bvg` */
  thumbnails: Record<string, ExampleThumbnailState>;
}

export const useExampleThumbnailStore = create<ExampleThumbnailStore>(() => ({ thumbnails: {} }));

/** The example file a machine-example card stands for; undefined for authored templates */
export const getExampleThumbnailPath = (entry: CatalogEntry): string | undefined =>
  entry.kind === 'machine-example' ? getExamples(entry.workarea)[entry.exampleKey] || undefined : undefined;

const setThumbnail = (path: string, state: ExampleThumbnailState): void => {
  const previous = useExampleThumbnailStore.getState().thumbnails[path];

  // a redrawn picture replaces the one shown from the cache
  if (previous?.status === 'ready') {
    URL.revokeObjectURL(previous.card);
    URL.revokeObjectURL(previous.detail);
  }

  useExampleThumbnailStore.setState(({ thumbnails }) => ({ thumbnails: { ...thumbnails, [path]: state } }));
};

const show = (path: string, images: ThumbnailImages): void =>
  setThumbnail(path, {
    card: URL.createObjectURL(images.card),
    detail: URL.createObjectURL(images.detail),
    status: 'ready',
  });

/** Drawing is the costly part: it waits until the browser has nothing more urgent to do */
const whenIdle = (): Promise<void> =>
  new Promise((resolve) => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => resolve(), { timeout: 1000 });
    else setTimeout(resolve, 0);
  });

const loadThumbnail = async (path: string): Promise<void> => {
  const cache = getThumbnailCache();
  let cached: CachedThumbnail | undefined;

  try {
    cached = await cache?.get(path);
  } catch (error) {
    console.warn('Failed to read the example thumbnail cache', error);
  }

  if (cached?.renderVersion !== THUMBNAIL_RENDER_VERSION) cached = undefined;

  // shown at once; the file is still read below, in case it changed since it was drawn
  if (cached) show(path, cached);

  let bytes: ArrayBuffer;

  try {
    bytes = await readBundledAsset(getExampleFileUrl(path));
  } catch (error) {
    // offline on web: a picture of the last bytes seen is still the right one to show
    if (!cached) setThumbnail(path, { status: 'failed' });

    console.warn('Failed to read the example for its thumbnail', path, error);

    return;
  }

  // without WebCrypto (an insecure origin) the size stands in for the hash
  const checksum = await sha256Hex(bytes).catch(() => `size:${bytes.byteLength}`);

  if (cached?.checksum === checksum) {
    cache?.put(path, { ...cached, usedAt: Date.now() }).catch(() => {});

    return;
  }

  await whenIdle();

  let images: ThumbnailImages;

  try {
    images = await renderExampleThumbnail(new TextDecoder().decode(bytes));
  } catch (error) {
    // a changed file that cannot be drawn keeps the picture of its previous bytes
    if (!cached) setThumbnail(path, { status: 'failed' });

    console.warn('Failed to draw the example thumbnail', path, error);

    return;
  }

  show(path, images);

  if (images.card.size + images.detail.size > MAX_THUMBNAIL_RECORD_BYTES) return;

  try {
    await cache?.put(path, { ...images, checksum, renderVersion: THUMBNAIL_RENDER_VERSION, usedAt: Date.now() });
  } catch (error) {
    // drawn again next session; nothing else depends on it
    console.warn('Failed to store the example thumbnail', error);
  }
};

let queue: Promise<void> = Promise.resolve();

/**
 * Asks for an example's picture once per session; later calls for the same path do nothing.
 * Examples are read and drawn one at a time, in the order the cards asked.
 */
export const requestExampleThumbnail = (path: string): void => {
  if (useExampleThumbnailStore.getState().thumbnails[path]) return;

  setThumbnail(path, { status: 'loading' });
  queue = queue.then(async () => {
    try {
      await loadThumbnail(path);
    } catch (error) {
      console.error('Failed to load the example thumbnail', path, error);

      if (useExampleThumbnailStore.getState().thumbnails[path]?.status === 'loading') {
        setThumbnail(path, { status: 'failed' });
      }
    }
  });
};

/** Resolves once every picture asked for so far is settled (specs) */
export const settleExampleThumbnails = (): Promise<void> => queue;
