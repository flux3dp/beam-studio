import { pruneToCanvas } from '@core/app/svgedit/canvases/scope';

import { BITMAP_SYMBOL, BITMAP_USE, getSymbolImage, href, imageForUse, setHref } from './model';

/** Include only placed definitions. During normal editing the defs live outside #svgcontent. */
export const referencedBitmapImages = (content: Element): SVGImageElement[] => {
  const refs = new Set(Array.from(content.querySelectorAll(BITMAP_USE), href));
  const images: SVGImageElement[] = [];

  for (const ref of refs) {
    if (!ref.startsWith('#')) continue;

    const image = getSymbolImage(content.ownerDocument.getElementById(ref.slice(1)));

    if (image) images.push(image);
  }

  return images;
};

/** Resolution is scoped to a placement, since two layers can ask for different DPI. */
export const jobBitmapDisplays = new Map<string, string>();

/** Only operate on detached copies. Downstream printing and clipping expect real image rectangles. */
const expand = (root: Element, job: boolean, allowDocumentRefs: boolean): void => {
  const sources = new Map(Array.from(root.querySelectorAll(BITMAP_SYMBOL), (symbol) => ['#' + symbol.id, symbol]));

  for (const use of root.querySelectorAll(BITMAP_USE)) {
    const symbol = sources.get(href(use));
    const image = !symbol && allowDocumentRefs ? imageForUse(use) : imageForUse(use, getSymbolImage(symbol));

    if (!image) throw new Error('Missing bitmap source');

    const fullResolution = job && jobBitmapDisplays.get(use.id);

    if (fullResolution) setHref(image, fullResolution);

    use.replaceWith(image);
  }

  for (const symbol of sources.values()) symbol.remove();
};

// Layer and local preview fragments deliberately omit defs. Complete job snapshots must carry their own.
export const expandBitmapUses = (root: Element, job = false): void => expand(root, job, true);

/** Saving must leave defs needed by undo alive. Only the serialized copy is pruned. */
export const bitmapScene = (scene: Element, canvasId?: string, job = false): Element => {
  if (!scene.querySelector(BITMAP_SYMBOL) && !(job && scene.querySelector(BITMAP_USE))) return scene;

  const result = scene.isConnected ? (scene.cloneNode(true) as Element) : scene;

  if (canvasId !== undefined) pruneToCanvas(result, canvasId);

  if (job) {
    expand(result, true, false);
  } else {
    const used = new Set(Array.from(result.querySelectorAll(BITMAP_USE), href));

    for (const symbol of result.querySelectorAll(BITMAP_SYMBOL)) {
      if (!used.has('#' + symbol.id)) symbol.remove();
    }
  }

  return result;
};
