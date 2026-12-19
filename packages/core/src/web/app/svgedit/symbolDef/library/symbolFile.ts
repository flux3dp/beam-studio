import { CanvasElements } from '@core/app/constants/canvasElements';
import NS from '@core/app/constants/namespaces';
import layerManager from '@core/app/svgedit/layer/layerManager';
import workareaManager from '@core/app/svgedit/workarea';
import { blobUrlToDataUrl } from '@core/helpers/image/originalColors';

import { SYMBOL_FORMAT_VERSION, SymbolAttr } from '../constants';
import { getDefLayerNames, getSymbolDef, getSymbolName } from '../getters';
import { getReferencedIds, HREF_ATTRS, replaceReferences } from '../utils/references';

export { getReferencedIds, replaceReferences };

/**
 * The symbol file (docs/prd/symbol.md §6.3): one SVG text file per symbol, holding the definition,
 * an empty group per layer it uses (the layer parameters), what the definition refers to in the
 * defs, and a thumbnail.
 */

export const SYMBOL_FILE_EXTENSION = 'bsym';
export const SYMBOL_FILE_VERSION = '1';

const FILE_VERSION_ATTR = 'data-symbol-file-version';
const WORKAREA_ATTR = 'data-workarea';
const THUMBNAIL_SIZE = 160;
/** what a layer of the canvas holds as objects */
const CONTENT_TAGS: ReadonlySet<string> = new Set(CanvasElements.visibleElems);

export interface SymbolFileData {
  content: string;
  id: string;
  name: string;
  thumbnail: string;
}

export interface ParsedSymbolFile {
  def: SVGSymbolElement;
  /** elements of the defs the definition refers to (imported SVG symbols, clip paths, gradients) */
  extraDefs: Element[];
  id: string;
  /** empty layer groups carrying the parameters of the layers the definition uses */
  layers: SVGGElement[];
  name: string;
  thumbnail: string;
  workarea: null | string;
}

/**
 * Rewrites the ids in CSS text, as selectors (#id) and in url(#id), to the ids in `idMap`: the CSS
 * of an imported SVG symbol is scoped by the symbol id and points at the defs inside the symbol
 */
export const replaceIdsInCss = (css: string, idMap: Map<string, string>): string =>
  // Plain hex colours are values, even if an imported selector has the same spelling.
  css.replace(
    /url\(\s*['"]?#([^'")\s]+)['"]?\s*\)|#(-?(?:[A-Za-z_]|\\[^\r\n])(?:[\w-]|\\[^\r\n])*)(?=[^{}]*\{)/g,
    (match, urlId: string | undefined, selectorId: string) => {
      const raw = urlId ?? selectorId;
      const id = urlId ?? selectorId.replace(/\\([^\da-fA-F\r\n])/g, '$1');
      const next = idMap.get(id);

      return next ? match.replace('#' + raw, '#' + next) : match;
    },
  );

/** Every element of the defs `def` refers to, directly or through another one, in document order */
export const collectReferencedDefs = (def: Element): Element[] => {
  const found = new Map<string, Element>();
  const queue = getReferencedIds(def);

  while (queue.length) {
    const id = queue.shift()!;

    if (found.has(id)) continue;

    const elem = document.getElementById(id);

    // only what lives in a defs; a symbol definition never refers to another (no nested symbols)
    if (!elem || !elem.closest('defs') || elem.hasAttribute(SymbolAttr.def)) continue;

    found.set(id, elem);
    queue.push(...getReferencedIds(elem));
  }

  // Cloning a definition already includes its internal gradients and clip paths. Keep only
  // the outermost definitions even when a child was found before the containing symbol.
  return Array.from(found.values()).filter((element) => {
    if (def.contains(element)) return false;

    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
      if (found.get(parent.id) === parent) return false;
    }

    return true;
  });
};

/** Turns the blob: urls of images in `root` into data urls, so the file stands on its own */
const inlineImages = async (root: Element): Promise<void> => {
  const tasks: Array<Promise<void>> = [];

  root.querySelectorAll('image').forEach((image) => {
    ['xlink:href', 'href', 'origImage'].forEach((name) => {
      const value = image.getAttribute(name);

      if (!value?.startsWith('blob:')) return;

      tasks.push(
        blobUrlToDataUrl(value).then((dataUrl) => {
          if (name === 'xlink:href') image.setAttributeNS(NS.XLINK, 'xlink:href', dataUrl);
          else image.setAttribute(name, dataUrl);
        }),
      );
    });
  });
  await Promise.all(tasks);
};

/** A PNG data url of `def` drawn with what it refers to, fitted in a square */
export const makeSymbolThumbnail = async (def: SVGSymbolElement, extraDefs: Element[]): Promise<string> => {
  const svg = document.createElementNS(NS.SVG, 'svg');
  const defs = document.createElementNS(NS.SVG, 'defs');
  const content = document.createElementNS(NS.SVG, 'g');

  svg.setAttributeNS(NS.XMLNS, 'xmlns', NS.SVG);
  svg.setAttributeNS(NS.XMLNS, 'xmlns:xlink', NS.XLINK);
  svg.setAttribute('style', 'position: absolute; left: -10000px; top: -10000px; visibility: hidden;');
  extraDefs.forEach((elem) => defs.appendChild(elem.cloneNode(true)));
  Array.from(def.children).forEach((group) => {
    Array.from(group.children).forEach((child) => content.appendChild(child.cloneNode(true)));
  });
  svg.append(defs, content);
  document.body.appendChild(svg);

  try {
    const { height, width, x, y } = content.getBBox();

    if (!width && !height) return '';

    const pad = Math.max(width, height) * 0.05;
    const size = Math.max(width, height) + pad * 2;

    svg.setAttribute('viewBox', `${x + width / 2 - size / 2} ${y + height / 2 - size / 2} ${size} ${size}`);
    svg.setAttribute('width', String(THUMBNAIL_SIZE));
    svg.setAttribute('height', String(THUMBNAIL_SIZE));
    svg.removeAttribute('style');
    // strokes keep their on-screen width in the thumbnail
    content.querySelectorAll('*').forEach((elem) => elem.setAttribute('vector-effect', 'non-scaling-stroke'));

    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));

    try {
      const image = new Image();

      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = reject;
        image.src = url;
      });

      const canvas = document.createElement('canvas');

      canvas.width = THUMBNAIL_SIZE;
      canvas.height = THUMBNAIL_SIZE;
      canvas.getContext('2d')?.drawImage(image, 0, 0, THUMBNAIL_SIZE, THUMBNAIL_SIZE);

      return canvas.toDataURL('image/png');
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch (error) {
    console.error('Failed to make symbol thumbnail', error);

    return '';
  } finally {
    svg.remove();
  }
};

/** An empty copy of a layer group: its parameters and title, without content */
const cloneLayerParams = (layer: Element, name: string): SVGGElement => {
  const copy = layer.cloneNode(false) as SVGGElement;
  const title = document.createElementNS(NS.SVG, 'title');

  copy.removeAttribute('id');
  copy.removeAttribute('style');
  title.textContent = name;
  copy.appendChild(title);

  return copy;
};

/**
 * Writes a symbol file.
 *
 * @param layers the layer groups holding the parameters, by layer name
 */
export const buildSymbolFile = async ({
  def,
  extraDefs,
  layers,
  thumbnail,
  workarea,
}: {
  def: SVGSymbolElement;
  extraDefs: Element[];
  layers: Map<string, Element>;
  thumbnail: string;
  workarea: string;
}): Promise<string> => {
  const svg = document.createElementNS(NS.SVG, 'svg');
  const metadata = document.createElementNS(NS.SVG, 'metadata');
  const thumbnailElem = document.createElementNS(NS.SVG, 'thumbnail');
  const defs = document.createElementNS(NS.SVG, 'defs');

  svg.setAttributeNS(NS.XMLNS, 'xmlns', NS.SVG);
  svg.setAttributeNS(NS.XMLNS, 'xmlns:xlink', NS.XLINK);
  svg.setAttribute(FILE_VERSION_ATTR, SYMBOL_FILE_VERSION);
  svg.setAttribute(WORKAREA_ATTR, workarea);
  thumbnailElem.textContent = thumbnail;
  metadata.appendChild(thumbnailElem);
  svg.appendChild(metadata);
  getDefLayerNames(def).forEach((name) => {
    const layer = layers.get(name);

    if (layer) svg.appendChild(cloneLayerParams(layer, name));
  });

  const defCopy = def.cloneNode(true) as SVGSymbolElement;

  defCopy.removeAttribute('id');
  // where this document got the symbol from says nothing about the file
  defCopy.removeAttribute(SymbolAttr.origin);
  defs.appendChild(defCopy);
  extraDefs.forEach((elem) => defs.appendChild(elem.cloneNode(true)));
  svg.appendChild(defs);
  await inlineImages(svg);

  return `<?xml version="1.0" encoding="utf-8"?>\n${new XMLSerializer().serializeToString(svg)}`;
};

/**
 * The symbol file of a definition of the current document, with the parameters of its canvas layers
 *
 * @param withThumbnail false for a file only read back by code (the clipboard), which skips rendering
 */
export const serializeFileSymbol = async (
  defId: string,
  { withThumbnail = true }: { withThumbnail?: boolean } = {},
): Promise<null | SymbolFileData> => {
  const def = getSymbolDef(defId);

  if (!def) return null;

  const extraDefs = collectReferencedDefs(def);
  const layers = new Map<string, Element>();

  getDefLayerNames(def).forEach((name) => {
    const layer = layerManager.getDocumentLayerByName(name)?.getGroup();

    if (layer) layers.set(name, layer);
  });

  const thumbnail = withThumbnail ? await makeSymbolThumbnail(def, extraDefs) : '';
  const content = await buildSymbolFile({ def, extraDefs, layers, thumbnail, workarea: workareaManager.model });

  return { content, id: defId, name: getSymbolName(def), thumbnail };
};

const isDataUrl = (value: null | string): value is string => !!value && value.startsWith('data:');

/**
 * A symbol file comes from outside (another user, a zip, the clipboard of another program), so the
 * whole of it goes through the whitelist an opened file goes through before any of it can reach the
 * document: no script, no event handler. On top of that, what an opened file may hold but a symbol
 * never needs is taken out: images and links that point outside the file, and CSS that is not that
 * of an imported SVG symbol or that loads more.
 */
const sanitizeSymbolFile = (root: Element): void => {
  // the whitelist does not know the original of an image; an opened file gets it back from the
  // image blocks of the .beam, a symbol file has it inline (inlineImages)
  const origImages = new Map(
    Array.from(root.querySelectorAll('image'))
      .map((image) => [image, image.getAttribute('origImage')] as const)
      .filter((entry): entry is [SVGImageElement, string] => isDataUrl(entry[1])),
  );

  window.svgedit.sanitize.sanitizeSvg(root);
  origImages.forEach((origImage, image) => image.setAttribute('origImage', origImage));

  root.querySelectorAll('image, a').forEach((elem) => {
    HREF_ATTRS.forEach((name) => {
      const value = elem.getAttribute(name);

      if (value === null) return;

      const allowed = elem.tagName === 'image' ? isDataUrl(value) : value.startsWith('#');

      if (!allowed) elem.removeAttribute(name);
    });
  });
  root.querySelectorAll('style').forEach((style) => {
    if (!style.closest(`symbol:not([${SymbolAttr.def}])`)) style.remove();
    else style.textContent = (style.textContent ?? '').replace(/@import[^;]*;?/gi, '');
  });
};

// Group titles and other metadata cannot produce artwork. Walk only group
// containers, so graphics inside defs and clip paths don't count as content.
function hasArtwork(root: Element): boolean {
  const groups = [root];

  while (groups.length) {
    const group = groups.pop()!;

    for (const child of group.children) {
      if (child.tagName === 'g') groups.push(child);
      else if (CONTENT_TAGS.has(child.tagName)) return true;
    }
  }

  return false;
}

/** Reads a symbol file; null when it is not one or its version is not supported */
export const parseSymbolFile = (text: string): null | ParsedSymbolFile => {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const root = doc.documentElement;

  if (!root || root.querySelector('parsererror') || root.tagName !== 'svg') return null;

  if (root.getAttribute(FILE_VERSION_ATTR) !== SYMBOL_FILE_VERSION) return null;

  // read before the content is sanitized: the root attributes and the metadata are not canvas markup
  const rawThumbnail = root.querySelector(':scope > metadata > thumbnail')?.textContent?.trim() ?? '';
  const thumbnail = rawThumbnail.startsWith('data:image/') ? rawThumbnail : '';
  const workarea = root.getAttribute(WORKAREA_ATTR);

  sanitizeSymbolFile(root);

  const def = root.querySelector(`:scope > defs > symbol[${SymbolAttr.def}]`) as null | SVGSymbolElement;

  if (!def) return null;

  // Keep reading unversioned definitions in legacy files. Explicit versions must match.
  const version = def.getAttribute(SymbolAttr.version);

  if (version !== null && version !== SYMBOL_FORMAT_VERSION) return null;

  // the content of a layer group is canvas objects only: anything else a file carries there (a
  // title, a desc) is no drawing and cannot be laid out for editing, so it is left out. A layer
  // group left empty goes too.
  def.querySelectorAll(`:scope > g[${SymbolAttr.defLayer}]`).forEach((group) => {
    Array.from(group.children)
      .filter((child) => !CONTENT_TAGS.has(child.tagName))
      .forEach((child) => child.remove());

    if (!hasArtwork(group)) group.remove();
  });

  // a definition without a layer group has no content the app can place: replacing a symbol with it
  // would empty every instance, so the file is refused as a damaged one
  if (!def.querySelector(`:scope > g[${SymbolAttr.defLayer}]`)) return null;

  const defs = def.parentElement!;
  const extraDefs = Array.from(defs.children).filter((child) => child !== def);
  const layers = Array.from(root.children).filter(
    (child): child is SVGGElement => child.tagName === 'g' && child.classList.contains('layer'),
  );

  return {
    def,
    extraDefs,
    id: def.getAttribute(SymbolAttr.def)!,
    layers,
    name: def.getAttribute(SymbolAttr.name) ?? '',
    thumbnail,
    workarea,
  };
};

/** `content` with the definition renamed to `name` */
export const renameSymbolFile = (content: string, name: string): string => {
  const doc = new DOMParser().parseFromString(content, 'image/svg+xml');
  const def = doc.querySelector(`symbol[${SymbolAttr.def}]`);

  if (!def) return content;

  def.setAttribute(SymbolAttr.name, name);

  return `<?xml version="1.0" encoding="utf-8"?>\n${new XMLSerializer().serializeToString(doc.documentElement)}`;
};
