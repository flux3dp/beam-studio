import { defSelector } from '@core/app/svgedit/symbolDef/constants';

/**
 * The images whose original is saved with the document (the image source block of a .beam, read
 * back by id on open): those on the canvas, and those of the symbol definitions. A definition is
 * not on the canvas, and its instances are rebuilt from it, so without the original of its images
 * every instance would lose its own at the next rebuild after a reopen (docs/prd/symbol.md S13).
 */
export const getImagesWithSource = (): Element[] =>
  Array.from(
    new Set([
      ...Array.from(document.querySelectorAll('#svgcontent image')),
      ...Array.from(document.querySelectorAll(`#svg_defs ${defSelector} image`)),
    ]),
  );
