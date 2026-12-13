import { currentBitmap } from '@core/app/svgedit/bitmapInstances/model';
import { GROUP_ANGLES_ATTR, GROUP_IDS_ATTR, rotateWholeGroups } from '@core/app/svgedit/group/crossLayerGroup';
import { BatchCommand, ChangeElementCommand } from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { captureAutoFitTarget } from '@core/app/svgedit/operations/autoFit/target';
import { pasteElements } from '@core/app/svgedit/operations/clipboard/actions/paste';
import { snapshotElements } from '@core/app/svgedit/operations/clipboard/class/Clipboard';
import type { Point } from '@core/app/svgedit/operations/clipboard/utils/circularArray';
import { normalizeAngle, rotatePoint } from '@core/app/svgedit/operations/clipboard/utils/circularArray';
import { moveElements } from '@core/app/svgedit/operations/move';
import { scaleFromPoint } from '@core/app/svgedit/operations/scaleFromPoint';
import selectionManager from '@core/app/svgedit/selection';
import { getRotationAngle, setRotationAngle } from '@core/app/svgedit/transform/rotation';
import { getBBox } from '@core/app/svgedit/utils/getBBox';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { AutoFitContour } from '@core/interfaces/IAutoFit';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import type { ImageDimension } from './AlignModal/dimension';
import { calculateDimensionCenter } from './AlignModal/dimension';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

const centerOf = (elem: SVGElement): Point => {
  const { height, width, x, y } = getBBox(elem);

  return { x: x + width / 2, y: y + height / 2 };
};

// Keep the same pivot as the preview, even when the rotated selection has an
// asymmetric bounding box. Only the members survive a temporary group's teardown.
const place = (elems: SVGElement[], from: Point, to: Point, angle: number, batch: BatchCommand) => {
  const offsets = elems.map((elem) => {
    const pivot = centerOf(elem);
    const target = rotatePoint(pivot, from, angle);

    return { x: to.x - from.x + target.x - pivot.x, y: to.y - from.y + target.y - pivot.y };
  });

  if (angle) {
    elems.forEach((elem) =>
      setRotationAngle(elem, normalizeAngle(getRotationAngle(elem) + angle), { parentCmd: batch }),
    );
    rotateWholeGroups(elems, angle).forEach(({ elem, oldAngles, oldIds }) => {
      batch.addSubCommand(new ChangeElementCommand(elem, { [GROUP_ANGLES_ATTR]: oldAngles, [GROUP_IDS_ATTR]: oldIds }));
    });
  }

  const dx = offsets.map(({ x }) => x);
  const dy = offsets.map(({ y }) => y);

  if (dx.some(Boolean) || dy.some(Boolean)) {
    const move = moveElements(dx, dy, elems, false, true);

    if (move && !move.isEmpty()) batch.addSubCommand(move);
  }
};

const validDimension = ({ height, rotation, width, x, y }: ImageDimension) =>
  height > 0 && width > 0 && [height, rotation, width, x, y].every(Number.isFinite);

const apply = async (
  element: SVGElement,
  contours: AutoFitContour[],
  mainIdx: number,
  initDimension: ImageDimension,
  imageDimension: ImageDimension,
  isCurrent = captureAutoFitTarget(element),
): Promise<void> => {
  const main = contours[mainIdx];

  if (
    !isCurrent() ||
    !main ||
    !validDimension(initDimension) ||
    !validDimension(imageDimension) ||
    contours.some(({ angle, center }) => ![angle, center[0], center[1]].every(Number.isFinite))
  ) {
    throw new Error('Invalid Auto Fit target');
  }

  const { height, rotation, width } = imageDimension;
  const box = getBBox(element);
  const temporary = selectionManager.isTempGroup(element);
  const sources = temporary
    ? (Array.from(element.children).filter(
        (child) => !child.hasAttribute('data-imageborder') && child.tagName !== 'title',
      ) as SVGElement[])
    : [element];

  if (!sources.length || !validDimension({ ...box, rotation }) || (temporary && element.getAttribute('transform'))) {
    throw new Error('Invalid Auto Fit artwork');
  }

  const batch = new BatchCommand('AutoFit');
  const copies: SVGElement[] = [];

  try {
    if (width !== box.width || height !== box.height) {
      const resize = scaleFromPoint(element, box, width / box.width, height / box.height);

      if (resize && !resize.isEmpty()) batch.addSubCommand(resize);
    }

    const initial = calculateDimensionCenter(initDimension);
    const final = calculateDimensionCenter(imageDimension);
    const origin = { x: main.center[0], y: main.center[1] };
    const target = { x: origin.x + final.x - initial.x, y: origin.y + final.y - initial.y };

    place(sources, centerOf(element), target, normalizeAngle(rotation - getRotationAngle(element)), batch);

    if (contours.length > 1) {
      // One local snapshot keeps each layer and group together without touching
      // the user's clipboard. Keep the temporary selection intact until commit.
      const cache = { ...snapshotElements(sources), isCurrent };

      for (const [index, contour] of contours.entries()) {
        if (index === mainIdx) continue;

        const result = await pasteElements({ cache, parentCmd: batch, selectElement: false, type: 'inPlace' });

        if (!isCurrent() || result?.elems.length !== sources.length) throw new Error('Incomplete Auto Fit paste');

        const elems = result.elems as SVGElement[];
        const angle = normalizeAngle(((contour.angle - main.angle) * 180) / Math.PI);
        const [x, y] = contour.center;

        place(elems, origin, { x, y }, angle, batch);
        copies.push(...elems);
      }
    }
  } catch (error) {
    batch.unapply();
    throw error;
  }

  if (batch.isEmpty()) return;

  if (temporary) {
    selectionManager.clearSelection(true);
    // Returning a last sibling to its layer appends it. Keep copies above the
    // originals, in the same order that the paste commands replay on redo.
    copies.forEach((copy) => copy.parentNode!.appendChild(copy));
  }

  const placed = [...sources.map(currentBitmap), ...copies];

  undoManager.addCommandToHistory(batch);
  selectionManager.multiSelect(placed);
  svgCanvas.call('changed', placed);
};

export default apply;
