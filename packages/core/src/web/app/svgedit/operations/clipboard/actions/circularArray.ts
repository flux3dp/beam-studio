import { GROUP_ANGLES_ATTR, GROUP_IDS_ATTR, rotateWholeGroups } from '@core/app/svgedit/group/crossLayerGroup';
import type { BatchCommand } from '@core/app/svgedit/history/history';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { moveElements } from '@core/app/svgedit/operations/move';
import { syncStlTransformsFromRects } from '@core/app/svgedit/stl/clipboard';
import { getRotationAngle, setRotationAngle } from '@core/app/svgedit/transform/rotation';
import { getBBox } from '@core/app/svgedit/utils/getBBox';

import { captureDestination, captureRead } from '../helpers/destination';
import type { Point } from '../utils/circularArray';
import { normalizeAngle, rotatePoint } from '../utils/circularArray';

import { copySelectedElements } from './copy';
import { pasteElements } from './paste';

interface CircularArrayParams {
  /** Rotation offset of each copy relative to the original, in degrees (see getCircularArrayAngles) */
  angles: number[];
  /** Centre of the array, in canvas px */
  center: Point;
  /** Turn each copy by its angle as well, so it keeps facing the centre */
  rotateCopies: boolean;
  /** Centre of the selection's bounding box, in canvas px; moved around the circle when copies are not turned */
  selectionCenter: Point;
}

interface CircularArrayOptions {
  /** When false, returns the BatchCommand without adding it to history (for preview mode) */
  addToHistory?: boolean;
  /** Called after each copy is placed, with the number of copies done and the total */
  onProgress?: (done: number, total: number) => void;
}

/** The point the element turns about: the centre of its box before its own rotation */
const getPivot = (elem: SVGElement): Point => {
  const { height, width, x, y } = getBBox(elem);

  return { x: x + width / 2, y: y + height / 2 };
};

const shiftVariableTextOffset = (elem: Element, offset: number) => {
  const targets = elem.getAttribute('data-vt-offset') ? [elem] : Array.from(elem.querySelectorAll('[data-vt-offset]'));

  targets.forEach((target) => {
    target.setAttribute('data-vt-offset', `${Number(target.getAttribute('data-vt-offset')) + offset}`);
  });
};

/**
 * Copies of the selection placed around a centre. The original stays in place; copy k is the selection
 * rotated by `angles[k - 1]` about `center`. Rotation uses `setRotationAngle`, the same path as the object
 * panel's rotation field, so later moves, resizes and exports treat the copies like any rotated object.
 */
export const generateSelectedElementCircularArray = async (
  { angles, center, rotateCopies, selectionCenter }: CircularArrayParams,
  { addToHistory = true, onProgress }: CircularArrayOptions = {},
): Promise<BatchCommand | null> => {
  const total = angles.length;
  const batchCmd = new history.BatchCommand('Circular array');
  const destinationIsCurrent = captureDestination();

  await copySelectedElements();

  if (!destinationIsCurrent()) return null;

  const cache = { isCurrent: captureRead(destinationIsCurrent) };

  for (let i = 0; i < total; i++) {
    const angle = angles[i];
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

    if (pasteRes) {
      const { cmd: pasteCmd, elems } = pasteRes;

      if (pasteCmd && !pasteCmd.isEmpty()) batchCmd.addSubCommand(pasteCmd);

      elems.forEach((elem) => shiftVariableTextOffset(elem, i + 1));

      let dx: number[];
      let dy: number[];

      if (rotateCopies) {
        const pivots = elems.map((elem) => getPivot(elem as SVGElement));

        elems.forEach((elem) => {
          const value = normalizeAngle(getRotationAngle(elem as SVGElement) + angle);

          setRotationAngle(elem as SVGElement, value, { parentCmd: batchCmd });
        });

        // Individual transforms bypass the temporary group's rotation path. Remember the
        // same turn once per outer group so the next absolute angle uses the right baseline.
        rotateWholeGroups(elems, angle).forEach(({ elem, oldAngles, oldIds }) => {
          batchCmd.addSubCommand(
            new history.ChangeElementCommand(elem, { [GROUP_ANGLES_ATTR]: oldAngles, [GROUP_IDS_ATTR]: oldIds }),
          );
        });

        const targets = pivots.map((pivot) => rotatePoint(pivot, center, angle));

        dx = targets.map((target, j) => target.x - pivots[j].x);
        dy = targets.map((target, j) => target.y - pivots[j].y);
      } else {
        const target = rotatePoint(selectionCenter, center, angle);

        dx = Array(elems.length).fill(target.x - selectionCenter.x);
        dy = Array(elems.length).fill(target.y - selectionCenter.y);
      }

      const moveCmd = moveElements(dx, dy, elems, false, true);

      if (moveCmd && !moveCmd.isEmpty()) batchCmd.addSubCommand(moveCmd);

      // the move was applied to the projection rects only; the 3D objects have to follow
      syncStlTransformsFromRects(elems, batchCmd);
    }

    onProgress?.(i + 1, total);
  }

  if (!cache.isCurrent()) {
    batchCmd.unapply();

    return null;
  }

  if (batchCmd.isEmpty()) return null;

  if (!addToHistory) return batchCmd;

  undoManager.addCommandToHistory(batchCmd);

  return null;
};
