import { getSVGEdit } from '@core/helpers/svg-editor-helper';

import changeAttribute from '../history/changeAttribute';
import { BatchCommand } from '../history/history';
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

  // A CSS radius overrides r. A rotation following a stretch also cannot
  // be taken out of order when baking the scale into the circle's geometry.
  if (
    element.tagName === 'circle' &&
    !localCoordinates &&
    sx === sy &&
    sx > 0 &&
    (element.style.getPropertyValue('r') ||
      (transforms.numberOfItems > 1 && utilities.getRotationAngle(element) && transforms.getItem(0).type !== 4))
  ) {
    // Keep repeated resizes bounded. Compose the leading matrix only so
    // an authored rotation remains separately editable.
    const prefix = new DOMMatrix([sx, 0, 0, sy, x * (1 - sx), y * (1 - sy)]);
    const original = element.getAttribute('transform') ?? '';
    const head = transforms.numberOfItems ? /^\s*matrix\([^)]+\)[,\s]*/.exec(original) : null;
    const { a, b, c, d, e, f } = head ? prefix.multiply(transforms.getItem(0).matrix) : prefix;
    const command = changeAttribute(element, {
      transform: `matrix(${a} ${b} ${c} ${d} ${e} ${f}) ${original.slice(head?.[0].length ?? 0)}`.trim(),
    });
    const batch = new BatchCommand('Resize circle');

    if (command) batch.addSubCommand(command);

    return batch;
  }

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
