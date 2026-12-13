import type { BatchCommand } from '@core/app/svgedit/history/history';
import history from '@core/app/svgedit/history/history';
import { moveElements } from '@core/app/svgedit/operations/move';
import selectionManager from '@core/app/svgedit/selection';
import { syncStlTransformsFromRects } from '@core/app/svgedit/stl/clipboard';

import undoManager from '../../../history/undoManager';
import { captureDestination, captureRead } from '../helpers/destination';

import { copySelectedElements } from './copy';
import { pasteElements } from './paste';

interface ArrayOptions {
  /** When false, returns the BatchCommand without adding to history (for preview mode) */
  addToHistory?: boolean;
  /** Called after each grid position is filled, with the number of positions done and the total to fill */
  onProgress?: (done: number, total: number) => void;
}

export const generateSelectedElementArray = async (
  interval: { dx: number; dy: number },
  { column, row }: { column: number; row: number },
  options: ArrayOptions = {},
): Promise<BatchCommand | null> => {
  const { addToHistory = true, onProgress } = options;
  const total = column * row - 1;
  let done = 0;
  const batchCmd = new history.BatchCommand('Grid elements');
  const destinationIsCurrent = captureDestination();

  await copySelectedElements();

  if (!destinationIsCurrent()) return null;

  const cache = { isCurrent: captureRead(destinationIsCurrent) };

  // Return the original selection to its layers before creating the copies.
  selectionManager.getSelectedElements(true);

  for (let i = 0; i < column; i++) {
    for (let j = 0; j < row; j++) {
      if (i !== 0 || j !== 0) {
        const pasteRes = await pasteElements({
          cache,
          isSubCmd: true,
          selectElement: false,
          type: 'inPlace',
        });

        if (!cache.isCurrent()) {
          pasteRes?.cmd.unapply(undefined);
          batchCmd.unapply();

          return null;
        }

        if (!pasteRes) {
          done += 1;
          onProgress?.(done, total);
          continue;
        }

        const { cmd: pasteCmd, elems } = pasteRes;

        elems.forEach((elem) => {
          if (elem.getAttribute('data-vt-offset')) {
            elem.setAttribute('data-vt-offset', `${Number(elem.getAttribute('data-vt-offset')) + i + j * column}`);
          } else {
            const subElems = Array.from(elem.querySelectorAll('[data-vt-offset]'));

            subElems.forEach((subElem) => {
              subElem.setAttribute(
                'data-vt-offset',
                `${Number(subElem.getAttribute('data-vt-offset')) + i + j * column}`,
              );
            });
          }
        });

        if (pasteCmd && !pasteCmd.isEmpty()) {
          batchCmd.addSubCommand(pasteCmd);
        }

        const dx = Array(elems.length).fill(i * interval.dx);
        const dy = Array(elems.length).fill(j * interval.dy);
        const moveCmd = moveElements(dx, dy, elems, false, true);

        if (moveCmd && !moveCmd.isEmpty()) {
          batchCmd.addSubCommand(moveCmd);
        }

        // the grid interval was applied to the projection rects only; the 3D objects have to follow
        syncStlTransformsFromRects(elems, batchCmd);

        done += 1;
        onProgress?.(done, total);
      }
    }
  }

  if (!cache.isCurrent()) {
    batchCmd.unapply();

    return null;
  }

  if (batchCmd.isEmpty()) {
    return null;
  }

  if (!addToHistory) {
    return batchCmd;
  }

  undoManager.addCommandToHistory(batchCmd);

  return null;
};
