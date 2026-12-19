import { GROUP_ANGLES_ATTR, GROUP_IDS_ATTR, rotateWholeGroups } from '@core/app/svgedit/group/crossLayerGroup';
import changeAttribute from '@core/app/svgedit/history/changeAttribute';
import type { BatchCommand } from '@core/app/svgedit/history/history';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { moveElements } from '@core/app/svgedit/operations/move';
import { syncStlTransformsFromRects } from '@core/app/svgedit/stl/clipboard';
import { getRotationAngle, setRotationAngle } from '@core/app/svgedit/transform/rotation';
import { getBBox } from '@core/app/svgedit/utils/getBBox';
import {
  hasRenderedTransform,
  placementAttributes,
  renderedLocalMatrix,
} from '@core/app/svgedit/utils/renderedLocalMatrix';

import { shiftVtOffsets } from '../helpers/shiftVtOffsets';
import type { Point } from '../utils/circularArray';
import { normalizeAngle, rotatePoint } from '../utils/circularArray';

import { prepareSelectedCopy } from './copy';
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
const getPivot = (elem: SVGElement, ignoreRotation = true): Point => {
  const { height, width, x, y } = getBBox(elem, { ignoreRotation });

  return { x: x + width / 2, y: y + height / 2 };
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
  const cache = await prepareSelectedCopy();
  // Every copy uses the same clipboard snapshot in the same order.
  let frames: Map<number, DOMMatrix> | undefined;

  if (!cache?.isCurrent()) return null;

  try {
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

        shiftVtOffsets(elems, i + 1);

        let dx: number[];
        let dy: number[];

        let movable = elems;

        if (rotateCopies) {
          // An explicit origin or CSS transform cannot be separated into a
          // pivot and translation. Compose the orbit with the rendered frame.
          if (i === 0) {
            elems.forEach((element, index) => {
              const copy = element as SVGElement;

              if (!hasRenderedTransform(copy)) return;

              frames ??= new Map();
              frames.set(index, renderedLocalMatrix(copy));
            });
          }

          if (frames) {
            const orbit = `rotate(${normalizeAngle(angle)} ${center.x} ${center.y})`;

            movable = elems.filter((element, index) => {
              const matrix = frames!.get(index);

              if (!matrix) return true;

              const command = changeAttribute(element, placementAttributes(element as SVGElement, orbit, matrix));

              if (command) batchCmd.addSubCommand(command);

              return false;
            });
          }

          // An imported rotation can pivot outside the object's box. Orbit the
          // visible center, then account for setRotationAngle recentering it.
          const targets = movable.map((elem) => rotatePoint(getPivot(elem as SVGElement, false), center, angle));

          movable.forEach((elem) => {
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

          const pivots = movable.map((elem) => getPivot(elem as SVGElement));

          dx = targets.map((target, j) => target.x - pivots[j].x);
          dy = targets.map((target, j) => target.y - pivots[j].y);
        } else {
          const target = rotatePoint(selectionCenter, center, angle);

          dx = Array(elems.length).fill(target.x - selectionCenter.x);
          dy = Array(elems.length).fill(target.y - selectionCenter.y);
        }

        const moveCmd = movable.length ? moveElements(dx, dy, movable, false, true) : null;

        if (moveCmd && !moveCmd.isEmpty()) batchCmd.addSubCommand(moveCmd);

        // the move was applied to the projection rects only; the 3D objects have to follow
        syncStlTransformsFromRects(elems, batchCmd);
      }

      onProgress?.(i + 1, total);
    }
  } catch (error) {
    batchCmd.unapply();

    throw error;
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
