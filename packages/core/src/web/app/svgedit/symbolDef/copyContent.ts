import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { replaceReferences } from './utils/references';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

const withDescendants = (elem: Element): Element[] => [elem, ...Array.from(elem.querySelectorAll('*'))];

/**
 * A copy of `elem` with new ids, as `drawing.copyElem` makes it, whose references to elements
 * inside it follow the new ids: copyElem renews the id of every descendant and leaves what points
 * at them (the `<textPath href>` of a text on a path, a `clip-path`) on the old ones, which are the
 * ids of the original. A definition and its instances are such copies of each other, so a reference
 * left on an original breaks once that original is gone.
 *
 * @param extraIds other ids to rewrite in the same pass (the defs a symbol file brings along)
 */
export const copyWithNewIds = (elem: Element, extraIds?: Map<string, string>): Element =>
  copySiblingsWithNewIds([elem], extraIds)[0];

// References may point forward or backward across siblings. Allocate the
// whole layer's ids before rewriting links once, including auxiliary defs.
export const copySiblingsWithNewIds = (elements: Element[], extraIds?: Map<string, string>): Element[] => {
  const drawing = svgCanvas.getCurrentDrawing();
  const idMap = new Map(extraIds);
  const copies = elements.map((elem) => {
    const copy = drawing.copyElem(elem) as Element;
    const originals = withDescendants(elem);
    const children = withDescendants(copy);

    if (originals.length === children.length) {
      originals.forEach((original, index) => {
        if (original.id && children[index].id) idMap.set(original.id, children[index].id);
      });
    }

    return copy;
  });

  if (idMap.size) copies.forEach((copy) => replaceReferences(copy, idMap));

  return copies;
};
