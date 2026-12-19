import { getSVGEdit } from '@core/helpers/svg-editor-helper';

import { recalculateDimensions, setStartTransform } from '../transform/recalculate';

/** Apply the dimension panel's translate–scale–translate around the measured origin. */
export function scaleFromPoint(
  element: SVGElement,
  { x, y }: { x: number; y: number },
  sx: number,
  sy: number,
  localCoordinates = false,
) {
  const root = element.ownerSVGElement!;
  const { math, transformlist, utilities } = getSVGEdit();
  const transforms = transformlist.getTransformList(element);
  const origin = root.createSVGTransform();
  const scale = root.createSVGTransform();
  const back = root.createSVGTransform();

  setStartTransform(element.getAttribute('transform'));

  // Normalize an explicit skew to the equivalent matrix so resizing acts
  // on the displayed frame. Leave the original spelling in the undo state.
  if (!localCoordinates && transforms.numberOfItems === 1) {
    const first = transforms.getItem(0);

    if (first.type === 5 || first.type === 6) {
      transforms.replaceItem(root.createSVGTransformFromMatrix(first.matrix), 0);
    }
  }

  const insertBeforeMatrix = !localCoordinates && math.hasMatrixTransform(transforms);

  if (!localCoordinates && !insertBeforeMatrix && transforms.numberOfItems) {
    // Appended scales act in local coordinates. The measured box includes
    // translations and axis scales after the optional editor rotation.
    const start = utilities.getRotationAngle(element) ? 1 : 0;

    if (start < transforms.numberOfItems) {
      const inverse = math.transformListToTransform(transforms, start).matrix.inverse();

      ({ x, y } = math.transformPoint(x, y, inverse));
    }
  }

  origin.setTranslate(-x, -y);
  scale.setScale(sx, sy);
  back.setTranslate(x, y);

  if (insertBeforeMatrix) {
    const position = utilities.getRotationAngle(element) ? 1 : 0;

    transforms.insertItemBefore(origin, position);
    transforms.insertItemBefore(scale, position);
    transforms.insertItemBefore(back, position);
  } else {
    transforms.appendItem(back);
    transforms.appendItem(scale);
    transforms.appendItem(origin);
  }

  return recalculateDimensions(element);
}
