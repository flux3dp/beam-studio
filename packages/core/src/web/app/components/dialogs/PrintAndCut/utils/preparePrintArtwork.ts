import NS from '@core/app/constants/namespaces';
import { BITMAP_USE } from '@core/app/svgedit/bitmapInstances/model';
import { getDocumentGeneration } from '@core/helpers/browserCopies/signals';
import { getOriginalImageHrefs, restoreOriginalColors } from '@core/helpers/image/originalColors';
import { prepareArtworkPreview } from '@core/helpers/image/prepareArtworkPreview';
import { buildWebFontFaceCss } from '@core/helpers/image/webFontFaceCss';
import { convertVariableText } from '@core/helpers/variableText';

import { getContentsLayers } from './contentsLayers';

/** Freeze only this sheet's layers and referenced symbols before asynchronous image and font reads. */
export const preparePrintArtwork = async (mode: 'contour' | 'pdf', exclude?: null | SVGGElement) => {
  const generation = getDocumentGeneration();
  const artwork = document.createElementNS(NS.SVG, 'svg');
  const revert = await convertVariableText();
  let preparing: Promise<void>;

  try {
    if (generation !== getDocumentGeneration()) throw new Error('Print and Cut: document changed');

    const layers = getContentsLayers(exclude);

    if (!layers.length) throw new Error('Print and Cut: no artwork to render');

    for (const layer of layers) {
      const clone = layer.cloneNode(true) as SVGGElement;

      clone.removeAttribute('clip-path');
      clone.removeAttribute('display');
      artwork.appendChild(clone);
    }

    // prepareArtworkPreview copies the defs synchronously. Undo temporary text before
    // waiting for any blobs, fonts or rasterization. Never switch symbols in the editor.
    preparing = prepareArtworkPreview(artwork);
  } finally {
    revert?.();
  }

  await preparing;

  if (mode === 'pdf') {
    restoreOriginalColors(artwork, await getOriginalImageHrefs(artwork));

    if (artwork.querySelector(BITMAP_USE)) throw new Error('Print and Cut: missing bitmap pixels');
  }

  // The isolated renderer reads href only. Do not serialize editor-only original bytes twice.
  artwork.querySelectorAll('image').forEach((image) => image.removeAttribute('origImage'));

  const fontFaceCss = await buildWebFontFaceCss([artwork]);
  const defs = artwork.querySelector('defs');

  defs?.remove();

  return { defsHtml: defs?.outerHTML ?? '', fontFaceCss, layersHtml: artwork.innerHTML };
};
