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
export const copyWithNewIds = (elem: Element, extraIds?: Map<string, string>): Element => {
  const copy = svgCanvas.getCurrentDrawing().copyElem(elem) as Element;
  const originals = withDescendants(elem);
  const copies = withDescendants(copy);
  const idMap = new Map(extraIds);

  // copyElem keeps the element structure, so the two lists pair up
  if (originals.length === copies.length) {
    originals.forEach((original, index) => {
      if (original.id && copies[index].id) idMap.set(original.id, copies[index].id);
    });
  }

  if (idMap.size) replaceReferences(copy, idMap);

  return copy;
};
