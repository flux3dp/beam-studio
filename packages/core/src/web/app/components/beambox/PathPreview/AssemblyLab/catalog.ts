import { partsWorker } from './partsWorker';
import { collectSources } from './sources';
import type { Part, Source } from './types';

interface Entry {
  ids: string;
  observer: MutationObserver;
  parts: Part[];
}

const catalog = new WeakMap<Element, Entry>();

function tessellate(sources: Source[], canvasIds: string[], signal: AbortSignal): Promise<Part[]> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) throw signal.reason ?? new DOMException('Assembly cancelled', 'AbortError');

    const worker = partsWorker();
    const stop = () => {
      worker.terminate();
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
    };
    const abort = () => {
      stop();
      reject(signal.reason ?? new Error('Assembly geometry unavailable'));
    };
    const timeout = setTimeout(abort, 30000);

    signal.addEventListener('abort', abort, { once: true });
    worker.onmessage = ({ data }: MessageEvent<null | Part[]>) => {
      if (!data) return abort();

      stop();
      resolve(data);
    };
    worker.onerror = (event) => {
      event.preventDefault();
      abort();
    };
    worker.onmessageerror = abort;
    try {
      worker.postMessage({ canvasIds, sources });
    } catch {
      abort();
    }
  });
}

// A negative result is cached too. Observe only the source tree, not tab state,
// the external canvas mask, preview camera, generated meshes or assembly history.
export async function catalogFor(root: Element, canvasIds: string[], signal: AbortSignal): Promise<Part[]> {
  const ids = JSON.stringify(canvasIds);
  const cached = catalog.get(root);

  if (cached && cached.ids === ids && !cached.observer.takeRecords().length) return cached.parts;

  cached?.observer.disconnect();
  catalog.delete(root);

  let changed = false;
  const observer = new MutationObserver(() => {
    changed = true;
    observer.disconnect();

    if (catalog.get(root)?.observer === observer) catalog.delete(root);
  });
  const options = { attributes: true, characterData: true, childList: true, subtree: true };
  const defs = root.ownerDocument.querySelector('#svg_defs defs');

  observer.observe(root, options);

  if (defs) observer.observe(defs, options);

  try {
    const sources = await collectSources(root, canvasIds, signal);
    const parts = sources.length ? await tessellate(sources, canvasIds, signal) : [];

    if (signal.aborted) throw signal.reason ?? new DOMException('Assembly cancelled', 'AbortError');

    if (!changed && !observer.takeRecords().length) catalog.set(root, { ids, observer, parts });

    return parts;
  } finally {
    if (catalog.get(root)?.observer !== observer) observer.disconnect();
  }
}
