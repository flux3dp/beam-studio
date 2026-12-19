/**
 * Inserting saved artwork: an independent, editable copy on the current layer, at its saved
 * physical size. It does not go through the icon importer, which scales content to 500 scene units.
 */
import changeAttribute from '@core/app/svgedit/history/changeAttribute';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import type { PlaceNewContentOptions } from '@core/app/svgedit/operations/placeNewContent';
import placeNewContent from '@core/app/svgedit/operations/placeNewContent';
import selectionManager from '@core/app/svgedit/selection';
import workareaManager from '@core/app/svgedit/workarea';
import updateElementColor from '@core/helpers/color/updateElementColor';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { parseFragment } from './fragment';
import { isUsableLaserLayer, layerFrame, prependFrame } from './layers';
import type { ArtworkBounds, ArtworkRecord } from './types';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

/** Whether the current layer can take an insert: visible, unlocked, an ordinary laser layer */
export const canInsertIntoCurrentLayer = (): boolean => isUsableLaserLayer(layerManager.getCurrentLayerElement());

/** Saved artwork is never scaled down: it waits for a work area it fits */
export const isLargerThanWorkarea = ({ height, width }: ArtworkBounds): boolean =>
  width > workareaManager.width || height > workareaManager.height;

/**
 * Places the saved artwork in the current layer through the usual place-in-view rule, with fresh
 * ids, recoloured by the destination layer, selected; insert, placement and selection are one
 * undo step. Everything is checked before the canvas is touched, and a failure part-way takes
 * the copy out again.
 * @returns the inserted element, or null when the stored fragment does not read back
 * @throws when the current layer cannot take it
 */
export const insertArtwork = (record: ArtworkRecord, placement?: PlaceNewContentOptions): null | SVGElement => {
  const layer = layerManager.getCurrentLayerElement();

  if (!layer || !isUsableLaserLayer(layer)) throw new Error('The current layer cannot take an insert');

  const copy = parseFragment(record.markup);

  if (!copy) return null;

  [copy, ...Array.from(copy.querySelectorAll('*'))].forEach((elem) => {
    elem.id = svgCanvas.getNextId();

    // ParseFragment returns plain presentation attributes, in document order.
    // Resolve a group stroke once per child for the destination layer's colour pass.
    if (elem !== copy && !elem.hasAttribute('stroke')) {
      const inherited = elem.parentElement?.getAttribute('stroke');

      if (inherited) elem.setAttribute('stroke', inherited);
    }
  });

  const fromCanvas = layerFrame(layer)?.inverse();

  layer.appendChild(copy);

  try {
    updateElementColor(copy, { preserveFillOpacity: true, preserveStrokeWidth: true });

    const batchCmd = new history.BatchCommand('Insert Saved Artwork');

    batchCmd.addSubCommand(new history.InsertElementCommand(copy));
    placeNewContent([copy as SVGGraphicsElement], batchCmd, placement);

    // Placement operates in scene units. Cancel any destination layer frame
    // afterwards so reinserting on the source layer cannot double its scale.
    if (fromCanvas) {
      const adjust = changeAttribute(copy, { transform: prependFrame(copy, fromCanvas) });

      if (adjust) batchCmd.addSubCommand(adjust);
    }

    undoManager.addCommandToHistory(batchCmd);
    selectionManager.selectOnly([copy]);
  } catch (error) {
    copy.remove();
    throw error;
  }

  return copy;
};
