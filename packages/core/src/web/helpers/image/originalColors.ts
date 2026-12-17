import { getSymbolImage, href, imageForUse, isBitmapUse, setHref } from '@core/app/svgedit/bitmapInstances/model';
import { referencedBitmapImages } from '@core/app/svgedit/bitmapInstances/scene';

/**
 * Layer color is applied to <image> via a color filter over a mono-processed
 * display bitmap (the untouched original is kept in the `origImage` attribute),
 * and to <use> by rendering a tinted bitmap symbol. For the print preview and
 * the exported pdf we want the artwork's original look instead.
 */

export const blobUrlToDataUrl = async (url: string): Promise<string> => {
  const response = await fetch(url);

  if (!response.ok) throw new Error('Could not read the local image');

  return blobToDataUrl(await response.blob());
};

export const blobToDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.onabort = () => reject(new Error('Image read cancelled'));
    reader.readAsDataURL(blob);
  });

/**
 * Map image element id → original image as data url, for contexts where blob
 * urls cannot load (an svg string rendered through an <img> element).
 */
export const getOriginalImageHrefs = async (artwork?: SVGSVGElement): Promise<Map<string, string>> => {
  const result = new Map<string, string>();
  const content = document.getElementById('svgcontent');
  // A prepared print scene carries its own definitions and only the layers on this sheet.
  const images = artwork
    ? [...artwork.querySelectorAll('image')]
    : [...document.querySelectorAll('#svgcontent g.layer image'), ...(content ? referencedBitmapImages(content) : [])];

  await Promise.all(
    images.map(async (image) => {
      const origImage = image.getAttribute('origImage');

      if (!origImage || !image.id) return;

      try {
        result.set(image.id, origImage.startsWith('data:') ? origImage : await blobUrlToDataUrl(origImage));
      } catch {
        // keep the displayed bitmap when the original cannot be read
      }
    }),
  );

  return result;
};

/** A fragment is a literal ID. A detached scene can own a different symbol with the same ID. */
export const restoreOriginalSymbol = (use: Element, symbols?: Map<string, Element>): void => {
  const ref = href(use);

  if (!ref.startsWith('#') || ref.length === 1) return;

  const symbol = symbols?.get(ref) ?? use.ownerDocument.getElementById(ref.slice(1));
  const originId = symbol?.tagName === 'symbol' && symbol.getAttribute('data-origin-symbol');

  if (!originId) return;

  const origin = symbols?.get('#' + originId) ?? use.ownerDocument.getElementById(originId);

  if (origin?.tagName === 'symbol') setHref(use, '#' + originId);
};

/**
 * Restore original colors inside a cloned subtree (layers or defs):
 * - remove the layer color filter from images
 * - swap the mono display bitmap back to the original image (`imageHrefs` for
 *   pdf export, the `origImage` attribute directly for the in-document preview)
 * - point uses at their vector origin symbol instead of the tinted bitmap symbol
 */
export const restoreOriginalColors = (root: Element, imageHrefs?: Map<string, string>): void => {
  const symbols = new Map(Array.from(root.querySelectorAll('symbol[id]'), (symbol) => ['#' + symbol.id, symbol]));

  // Restore existing images before expanding uses. A placement's original is keyed by
  // the source image ID, not by the placement ID.
  root.querySelectorAll('image').forEach((image) => {
    image.removeAttribute('filter');

    const original = imageHrefs ? imageHrefs.get(image.id) : image.getAttribute('origImage');

    if (original) setHref(image, original);
  });

  root.querySelectorAll('use').forEach((use) => {
    if (!isBitmapUse(use)) {
      restoreOriginalSymbol(use, symbols);

      return;
    }

    const ref = href(use);

    if (!ref.startsWith('#') || ref.length === 1) return;

    const source = getSymbolImage(symbols.get(ref) ?? use.ownerDocument.getElementById(ref.slice(1)));
    const image = imageForUse(use, source);

    if (!source || !image) return;

    const original = imageHrefs ? imageHrefs.get(source.id) : source.getAttribute('origImage');

    if (original) setHref(image, original);

    image.removeAttribute('filter');
    use.replaceWith(image);
  });
};
