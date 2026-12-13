import { v4 as uuid } from 'uuid';

import updateImageDisplay from '@core/helpers/image/updateImageDisplay';

import { bitmapSource, getSymbolImage, setHref } from './model';

// A source can have both a grayscale and a full-colour rendering. Never repaint the shared
// definition for a single destination layer. Keep geometry, tint and machining settings on the use.
const variants = new WeakMap<Element, Element>();
const rendering = new WeakMap<Element, Promise<void>>();

/** A workarea conversion can create the second display while the source URL is being sanitized. */
export const getBitmapVariantImage = (image: SVGImageElement): null | SVGImageElement =>
  image.parentElement ? getSymbolImage(variants.get(image.parentElement)) : null;

// Standalone photos are resampled by updateImageDisplay on paste and when returned from
// a temporary selection group. Save just the sampling dimensions for that placement.
// A job will render once per distinct size, instead of repainting every copy on selection.
export const displaySizes = new WeakMap<Element, { height: number; width: number }>();

export const rememberDisplaySize = (use: Element): void => {
  displaySizes.set(use, {
    height: Number.parseFloat(use.getAttribute('height') || '0'),
    width: Number.parseFloat(use.getAttribute('width') || '0'),
  });
};

export const updateBitmapDisplay = async (use: Element, fullColor: boolean): Promise<void> => {
  const image = bitmapSource(use);
  const symbol = image?.parentElement;

  if (!image || !symbol || !symbol.parentElement) return;

  // During load, original blobs are restored after the layer colors. That refresh uses
  // native dimensions and discards any previous per-placement resampling.
  if (image.hasAttribute('origImage')) rememberDisplaySize(use);

  if (fullColor) use.setAttribute('data-fullcolor', '1');
  else use.removeAttribute('data-fullcolor');

  if ((image.getAttribute('data-fullcolor') === '1') === fullColor) return;

  let variant = variants.get(symbol);

  if (!variant) {
    variant = symbol.cloneNode(true) as Element;
    variant.id = 'bitmap-' + uuid();

    const pixels = getSymbolImage(variant)!;

    pixels.id = variant.id + '-pixels';

    if (fullColor) pixels.setAttribute('data-fullcolor', '1');
    else pixels.removeAttribute('data-fullcolor');

    variants.set(symbol, variant);
    variants.set(variant, symbol);
    rendering.set(variant, updateImageDisplay(pixels, { useNativeSize: true }));
  }

  if (!variant.parentElement) symbol.parentElement.appendChild(variant);

  setHref(use, '#' + variant.id);

  if (fullColor) use.setAttribute('display-fullcolor', '1');
  else use.removeAttribute('display-fullcolor');

  await rendering.get(variant);
};
