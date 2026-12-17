import { dashShapes } from '@core/app/svgedit/dashes/pattern';
import { resolveLocalHref } from '@core/app/svgedit/utils/href';

import type { Picture } from './render';
import { renderThumbnail } from './render';

type Listener = (picture?: null | Picture) => void;

interface Entry {
  listeners: Set<Listener>;
  observer: MutationObserver;
  picture?: null | Picture;
  version: number;
}

const cache = new WeakMap<SVGElement, Entry>();
const recent = new Set<Entry>();
const queue = new Map<SVGElement, Entry>();
const MAX_RECENT = 96;
const MAX_CONCURRENT = 3;
let frame: number | undefined;
let running = 0;

// Cold entries retain a small raster and observe edits until eviction. They never retain the
// artwork itself, its document or the original photograph through the cache.
const invalidate = (entry: Entry) => {
  entry.observer.disconnect();
  entry.version++;
  entry.picture = undefined;
  recent.delete(entry);
  entry.listeners.forEach((listener) => listener());
};

// The editor briefly widens paths under the pointer. The miniature already normalizes
// their stroke width, so hovering and renaming must not discard the cached picture.
const changesPicture = ({ attributeName, target }: MutationRecord) => {
  if (attributeName === 'data-object-name' || attributeName === 'pointer-events') return false;

  return attributeName !== 'stroke-width' || !(target instanceof Element && target.matches(dashShapes));
};

const createEntry = (): Entry => {
  const entry: Entry = {
    listeners: new Set(),
    observer: new MutationObserver((records) => {
      if (records.some(changesPicture)) invalidate(entry);
    }),
    version: 0,
  };

  return entry;
};

const watch = (element: SVGElement, observer: MutationObserver) => {
  const options = { attributes: true, characterData: true, childList: true, subtree: true };

  observer.observe(element, options);

  const references = [...element.querySelectorAll('use, textPath')];

  if (element.localName === 'use') references.push(element);

  // Follow the same local definitions as drawArtwork, including a symbol inside a symbol.
  const visited = new Set<Element>();

  for (const reference of references) {
    const target = resolveLocalHref(reference, element.ownerDocument);

    if (!target || element.contains(target) || visited.has(target)) continue;

    if (visited.size >= 64 || target.getElementsByTagName('*').item(1500)) break;

    visited.add(target);
    observer.observe(target, options);
    references.push(...target.querySelectorAll('use, textPath'));
  }
};

async function render(element: SVGElement, entry: Entry) {
  const { version } = entry;

  running++;
  try {
    watch(element, entry.observer);

    const picture = await renderThumbnail(element);

    if (entry.version === version) entry.picture = picture;
  } catch {
    // Missing bounds, an unsupported import or a disposed bitmap keeps the type icon.
    if (entry.version === version) entry.picture = null;
  } finally {
    running--;

    if (entry.version === version) entry.listeners.forEach((listener) => listener(entry.picture));

    schedule();
  }
}

// Both host lists virtualize rows. Delay bounds reads until after mount so a fast scroll
// can drop superseded rows before doing work and only a few image decodes run at once.
function schedule() {
  if (!queue.size || frame !== undefined || running >= MAX_CONCURRENT) return;

  frame = requestAnimationFrame(() => {
    frame = undefined;

    for (const [element, entry] of queue) {
      if (running >= MAX_CONCURRENT) break;

      queue.delete(element);
      void render(element, entry);
    }
  });
}

export function watchThumbnail(element: SVGElement, update: (picture: null | Picture) => void) {
  const entry = cache.get(element) ?? createEntry();

  cache.set(element, entry);
  recent.delete(entry);

  const listener: Listener = (picture) => {
    if (picture !== undefined) {
      update(picture);
    } else {
      queue.set(element, entry);
      schedule();
    }
  };

  // A second mounted consumer joins any pending request for this element.
  if (!entry.listeners.size || entry.picture !== undefined) listener(entry.picture);

  entry.listeners.add(listener);

  return () => {
    entry.listeners.delete(listener);

    if (entry.listeners.size) return;

    queue.delete(element);

    if (!queue.size && frame !== undefined) {
      cancelAnimationFrame(frame);
      frame = undefined;
    }

    if (!entry.picture) {
      invalidate(entry);

      return;
    }

    recent.add(entry);

    if (recent.size > MAX_RECENT) invalidate(recent.values().next().value!);
  };
}
