import { v4 as uuid } from 'uuid';

import NS from '@core/app/constants/namespaces';
import CustomCommand from '@core/app/svgedit/history/CustomCommand';
import { is3dProjection } from '@core/app/svgedit/stl/getters';
import findDefs from '@core/app/svgedit/utils/findDef';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import { replaceBitmap } from './changes';
import {
  BITMAP_USE,
  getSymbolImage,
  hasBitmapArtworkFilter,
  href,
  imageForUse,
  isBitmapUse,
  makeUse,
  setHref,
} from './model';

type References = Record<string, Element>;

// Clipboard data is a snapshot. Only a same-document paste can also promote the live original.
const originals = new WeakMap<Element, SVGImageElement>();
const localCopies = new WeakMap<Element, Element>();
const settings = ['data-shading', 'data-threshold', 'data-fullcolor', 'display-fullcolor'];

const samePixels = (a: Element, b: Element): boolean =>
  a.getAttribute('origImage') === b.getAttribute('origImage') &&
  settings.every((name) => a.getAttribute(name) === b.getAttribute(name)) &&
  href(a) === href(b);

const newId = () => 'bitmap-' + uuid();

const createSymbol = (source: SVGImageElement): SVGSymbolElement => {
  const symbol = document.createElementNS(NS.SVG, 'symbol');
  const image = document.createElementNS(NS.SVG, 'image');

  symbol.id = newId();
  symbol.setAttribute('data-bitmap', '1');
  symbol.setAttribute('viewBox', '0 0 1 1');
  symbol.setAttribute('preserveAspectRatio', 'none');
  image.id = symbol.id + '-pixels';
  image.setAttribute('width', '1');
  image.setAttribute('height', '1');
  image.setAttribute('preserveAspectRatio', 'none');
  setHref(image, href(source));

  for (const key of ['origImage', ...settings]) {
    const value = source.getAttribute(key);

    if (value !== null) image.setAttribute(key, value);
  }

  symbol.appendChild(image);
  originals.set(symbol, source);

  return symbol;
};

// A use establishes its own viewport at x,y. CSS image geometry and
// user-space effects on the image would no longer describe the same pixels.
const canSharePlacement = (image: SVGImageElement): boolean => {
  if (image.hasAttribute('clip-path') || image.hasAttribute('mask') || hasBitmapArtworkFilter(image)) return false;

  if (!image.hasAttribute('style')) return true;

  const { style } = image;

  return !['x', 'y', 'width', 'height', 'clip-path', 'mask', 'mask-image', 'filter'].some((name) =>
    style.getPropertyValue(name),
  );
};

const eligible = (image: SVGImageElement): boolean =>
  // Shared previews can be resized independently. A calibrated bitmap needs
  // the original pixel grid for its pass to remain registered after reopening.
  image.getAttribute('data-gradient-calibration') !== '1' &&
  !is3dProjection(image) &&
  canSharePlacement(image) &&
  !image.closest('symbol,defs,clipPath,mask,pattern') &&
  Number(image.getAttribute('width')) > 0 &&
  Number(image.getAttribute('height')) > 0 &&
  href(image).startsWith('data:image/') &&
  (image.getAttribute('preserveAspectRatio') ?? 'none') === 'none';

/** Copy alone never changes the source document or its undo history. */
export const snapshotBitmaps = (root: Element, refs: References): Element => {
  const originalsInTree =
    root.tagName === 'image' ? [root as SVGImageElement] : Array.from(root.querySelectorAll('image'));

  if (!originalsInTree.some(eligible) && !isBitmapUse(root) && !root.querySelector(BITMAP_USE)) return root;

  const copy = root.cloneNode(true) as Element;
  const images = copy.tagName === 'image' ? [copy] : Array.from(copy.querySelectorAll('image'));

  for (const [index, image] of images.entries()) {
    const original = originalsInTree[index];

    if (!eligible(original)) continue;

    const symbol = createSymbol(original);
    const use = makeUse(image, symbol.id);

    refs['#' + symbol.id] = symbol;

    if (image === copy) return use;

    image.replaceWith(use);
  }

  return copy;
};

type ResolveReference = (id: string) => Element | undefined;

const bitmapPlacements = (root: Element) =>
  isBitmapUse(root) ? [root] : Array.from(root.querySelectorAll(BITMAP_USE));

/** Clipboard keys can map to newly assigned IDs. Never resolve a missing entry in the destination document. */
export const hasValidBitmapRefs = (root: Element, resolve: ResolveReference): boolean =>
  bitmapPlacements(root).every((placement) => {
    const ref = href(placement);

    if (!ref.startsWith('#') || ref.length === 1) return false;

    const pixels = getSymbolImage(resolve(ref));

    return Boolean(pixels && href(pixels).trim());
  });

/** Bind the copied placements to document definitions before any selection or rendering takes place. */
export const installBitmaps = (
  root: Element,
  batch: IBatchCommand,
  resolve: ResolveReference,
  asImages = false,
): Element => {
  for (const placement of bitmapPlacements(root)) {
    const ref = href(placement);
    const source = resolve(ref);
    const pixels = getSymbolImage(source);

    // Layer duplication already shares installed definitions. Clipboard imports preflight the entire batch.
    if (!source || !pixels) continue;

    if (asImages) {
      const image = imageForUse(placement, pixels);

      if (!image) continue;

      if (placement === root) return image;

      placement.replaceWith(image);
      continue;
    }

    const defs = findDefs();
    // A clipboard can survive replacing a project, including undoing the replacement.
    // Never move a definition out of another project's detached defs.
    const local = localCopies.get(source);
    let symbol: Element = local?.parentNode === defs ? local : source;
    const existing = document.getElementById(symbol.id);
    const existingPixels = getSymbolImage(existing);

    if (
      existing?.parentNode === defs &&
      (existing === symbol || (existingPixels && samePixels(pixels, existingPixels)))
    ) {
      symbol = existing;
    } else {
      // A clipboard may outlive its document or refer to a different tab's conflicting IDs.
      if (existing || document.getElementById(pixels.id) || source.parentNode) {
        symbol = source.cloneNode(true) as Element;
        symbol.id = newId();
        getSymbolImage(symbol)!.id = symbol.id + '-pixels';
        localCopies.set(source, symbol);
      }

      const command = new CustomCommand(
        'Install bitmap definition',
        () => defs.appendChild(symbol),
        () => symbol.remove(),
      );

      command.apply();
      batch.addSubCommand(command);
    }

    setHref(placement, '#' + symbol.id);

    const original = originals.get(source);

    if (
      original?.isConnected &&
      original.closest('#svgcontent') &&
      eligible(original) &&
      samePixels(original, pixels)
    ) {
      replaceBitmap(original, makeUse(original, symbol.id), batch);
    }
  }

  return root;
};
