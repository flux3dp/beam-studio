import type { BatchCommand } from '@core/app/svgedit/history/history';
import history from '@core/app/svgedit/history/history';
import { moveElements } from '@core/app/svgedit/operations/move';
import selectionManager from '@core/app/svgedit/selection';
import { syncStlTransformsFromRects } from '@core/app/svgedit/stl/clipboard';
import { SymbolAttr } from '@core/app/svgedit/symbolDef/constants';
import { isSymbolInstance } from '@core/app/svgedit/symbolDef/getters';

import undoManager from '../../../history/undoManager';

import { copySelectedElements } from './copy';
import { clearCache, pasteElements } from './paste';

interface ArrayOptions {
  /** When false, returns the BatchCommand without adding to history (for preview mode) */
  addToHistory?: boolean;
}

export const generateSelectedElementArray = async (
  interval: { dx: number; dy: number },
  { column, row }: { column: number; row: number },
  options: ArrayOptions = {},
): Promise<BatchCommand | null> => {
  const { addToHistory = true } = options;
  const batchCmd = new history.BatchCommand('Grid elements');

  await copySelectedElements();

  const arrayElements = [...selectionManager.getSelectedElements(true)];
  let isCached = false;

  for (let i = 0; i < column; i++) {
    for (let j = 0; j < row; j++) {
      if (i !== 0 || j !== 0) {
        const pasteRes = await pasteElements({
          isSubCmd: true,
          selectElement: false,
          type: 'inPlace',
          useCache: isCached,
        });

        if (!pasteRes) continue;

        isCached = true;

        const { cmd: pasteCmd, elems } = pasteRes;

        arrayElements.push(...(elems as SVGGElement[]));

        elems.forEach((elem) => {
          if (isSymbolInstance(elem)) {
            // the instance offset is what survives a rebuild; the copies carry definition + instance
            // offset, so both move by the same step (docs/prd/symbol.md §5.8). Every part of the
            // instance gets it, also one without variable text now: an edit may add some there.
            const step = i + j * column;

            if (step) {
              elem.setAttribute(SymbolAttr.vtOffset, `${(Number(elem.getAttribute(SymbolAttr.vtOffset)) || 0) + step}`);
            }

            elem.querySelectorAll('[data-vt-offset]').forEach((subElem) => {
              subElem.setAttribute('data-vt-offset', `${Number(subElem.getAttribute('data-vt-offset')) + step}`);
            });
          } else if (elem.getAttribute('data-vt-offset')) {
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
      }
    }
  }

  clearCache();

  if (batchCmd.isEmpty()) {
    return null;
  }

  if (!addToHistory) {
    return batchCmd;
  }

  undoManager.addCommandToHistory(batchCmd);

  return null;
};
