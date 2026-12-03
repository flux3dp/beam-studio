/**
 * The flux-id web font catalog: fonts published after this build, merged over the bundled webFonts.ts list.
 * Spec: docs/prd/remote-web-font-catalog/remote-web-font-catalog.md §8.1, §9.
 *
 * The last good response is kept in storage so startup can merge it synchronously, before anything reads the font
 * list; the network refresh runs once per app start and never replaces a good cache with a bad response.
 */
import { axiosFluxId } from '@core/helpers/api/flux-id';
import type { ResponseWithError } from '@core/helpers/api/flux-id';
import storage from '@core/implementations/storage';
import type { WebFontCatalogEntry } from '@core/interfaces/IFont';

const CATALOG_PATH = 'api/beam-studio/web-fonts';
const CATALOG_VERSION = 1;
const STORAGE_KEY = 'web-font-catalog';

const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
// Every client and machine downloads what an entry points at, so only https URLs are accepted.
const isHttpsUrl = (value: unknown): value is string => isText(value) && value.startsWith('https://');

const isCatalogEntry = (value: unknown): value is WebFontCatalogEntry => {
  if (!value || typeof value !== 'object') return false;

  const entry = value as Record<string, unknown>;

  return (
    isText(entry.family) &&
    isText(entry.postscriptName) &&
    isText(entry.fileName) &&
    isText(entry.style) &&
    isText(entry.displayName) &&
    isHttpsUrl(entry.url) &&
    typeof entry.weight === 'number' &&
    typeof entry.italic === 'boolean' &&
    typeof entry.fontkitError === 'boolean' &&
    typeof entry.hidden === 'boolean' &&
    (entry.previewUrl === undefined || isHttpsUrl(entry.previewUrl)) &&
    (entry.supportLangs === undefined || (Array.isArray(entry.supportLangs) && entry.supportLangs.every(isText)))
  );
};

/** Keep the valid entries: one malformed entry must not cost every other font. */
const pickEntries = (fonts: unknown): WebFontCatalogEntry[] =>
  Array.isArray(fonts) ? fonts.filter(isCatalogEntry) : [];

/**
 * Whether this install has ever stored a good catalog (an empty one counts). Without one, a family nobody recognises
 * may be a catalog font this install has not seen yet (remote-web-font-catalog PRD §8.3).
 */
export const hasCache = (): boolean => {
  const cached: unknown = storage.get(STORAGE_KEY);

  return !!cached && typeof cached === 'object' && Array.isArray((cached as { fonts?: unknown }).fonts);
};

/** The last good catalog, synchronously. Missing or corrupt storage gives an empty list. */
export const getCached = (): WebFontCatalogEntry[] => {
  const cached: unknown = storage.get(STORAGE_KEY);

  return cached && typeof cached === 'object' ? pickEntries((cached as { fonts?: unknown }).fonts) : [];
};

type CatalogListener = (fonts: WebFontCatalogEntry[]) => void;

const listeners = new Set<CatalogListener>();

/** Called with each fetched catalog, before `ready` settles, so `ready` means "merged" (fontHelper registers). */
export const onCatalogUpdate = (listener: CatalogListener): (() => void) => {
  listeners.add(listener);

  return () => listeners.delete(listener);
};

let resolveReady: () => void;

/** Settles once the first refresh() is over and its result has reached the listeners, success or not. */
export const ready = new Promise<void>((resolve) => {
  resolveReady = resolve;
});

let refreshPromise: null | Promise<null | WebFontCatalogEntry[]> = null;

/**
 * Fetch the catalog once per app start (PRD §11 decision 6). Resolves to the new entries, or null when the request
 * failed or the response was unusable, in which case the cache is left as it was. Never rejects.
 */
export const refresh = (): Promise<null | WebFontCatalogEntry[]> => {
  refreshPromise ??= (async () => {
    try {
      // axiosFluxId resolves failed requests to `{ error }` instead of rejecting (flux-id/base.ts interceptor).
      const { data, error } = (await axiosFluxId.get(CATALOG_PATH)) as ResponseWithError;

      if (error) {
        console.warn('Failed to fetch the web font catalog', error);

        return null;
      }

      if (!data || data.version !== CATALOG_VERSION || !Array.isArray(data.fonts)) {
        console.warn('Ignoring web font catalog with unexpected shape or version', data?.version);

        return null;
      }

      const fonts = pickEntries(data.fonts);

      storage.set(STORAGE_KEY, { fetchedAt: Date.now(), fonts });
      listeners.forEach((listener) => {
        try {
          listener(fonts);
        } catch (error) {
          console.error('Web font catalog listener failed', error);
        }
      });

      return fonts;
    } catch (error) {
      console.warn('Failed to fetch the web font catalog', error);

      return null;
    } finally {
      resolveReady();
    }
  })();

  return refreshPromise;
};

/** Resolves when `ready` settles or after `timeoutMs`, whichever comes first (PRD §8.3, §11 decision 3). */
export const waitForReady = (timeoutMs: number): Promise<void> =>
  Promise.race([ready, new Promise<void>((resolve) => setTimeout(resolve, timeoutMs))]);
