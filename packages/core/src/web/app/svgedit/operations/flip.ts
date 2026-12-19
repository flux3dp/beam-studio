import history from '@core/app/svgedit/history/history';
import selectionManager from '@core/app/svgedit/selection';
import selector from '@core/app/svgedit/selector';
import jimpHelper from '@core/helpers/jimp-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { IBatchCommand, ICommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { GROUP_ANGLES_ATTR, GROUP_IDS_ATTR, reflectGroupAngles } from '../group/crossLayerGroup';
import changeAttribute from '../history/changeAttribute';
import undoManager from '../history/undoManager';
import { isSymbolInstance } from '../symbolDef/getters';
import { recalculateDimensions, setStartTransform } from '../transform/recalculate';
import { getRotationAngle, setRotationAngle } from '../transform/rotation';
import { rotationPivot } from '../transform/shapeFrame';
import { getTransformList } from '../transform/transformlist';
import { getBBox } from '../utils/getBBox';
import { hasRenderedTransform, placementAttributes, renderedLocalMatrix } from '../utils/renderedLocalMatrix';

import { moveElements } from './move';
import { scaleFromPoint } from './scaleFromPoint';

const { svgedit } = window;

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

interface Point {
  x: number;
  y: number;
}

// A rotation about P maps the unrotated center C to C'. Negating its
// angle about C + C' - P keeps C' fixed. Leading translations move the
// entire rotation frame, so remove them from C for this calculation.
function reflectedRotation(element: SVGGraphicsElement, center: Point): string | undefined {
  const list = element.transform?.baseVal;

  if (!list?.numberOfItems) return;

  let { x, y } = center;
  let rotation: SVGTransform | undefined;
  const parts: string[] = [];

  for (let i = 0; i < list.numberOfItems; i++) {
    const item = list.getItem(i);

    if (item.type === 2) {
      const { e, f } = item.matrix;

      if (!rotation) {
        x -= e;
        y -= f;
      }

      parts.push(`translate(${e} ${f})`);
    } else if (item.type === 4 && !rotation && item.angle % 360) {
      rotation = item;

      const pivot = rotationPivot(item);
      const { a, b, c, d, e, f } = item.matrix;
      const px = x + a * x + c * y + e - pivot.x;
      const py = y + b * x + d * y + f - pivot.y;

      parts.push(`rotate(${-item.angle} ${px} ${py})`);
    } else {
      return;
    }
  }

  return rotation ? parts.join(' ') : undefined;
}

/** Each axis is 1 (keep) or -1 (mirror). */
interface FlipParams {
  horizon: number;
  vertical: number;
}

const addSubCommand = (batchCmd: IBatchCommand, cmd?: ICommand | null) => {
  if (!cmd || ('isEmpty' in cmd && (cmd as IBatchCommand).isEmpty())) return;

  batchCmd.addSubCommand(cmd);
};

/** Mirror the raster data of an image in place (both the display href and the original source). */
const flipImage = async (image: SVGImageElement, { horizon, vertical }: FlipParams): Promise<IBatchCommand> => {
  const batchCmd = new history.BatchCommand('Flip image');
  const origImage = image.getAttribute('origImage');

  if (origImage) {
    const data = await jimpHelper.urlToImage(origImage);

    data.flip(horizon === -1, vertical === -1);
    addSubCommand(batchCmd, changeAttribute(image, { origImage: await jimpHelper.imageToUrl(data) }));
  }

  const flipCanvas = document.createElement('canvas');
  const ctx = flipCanvas.getContext('2d')!;

  flipCanvas.width = Number(image.getAttribute('width'));
  flipCanvas.height = Number(image.getAttribute('height'));
  ctx.translate(horizon < 0 ? flipCanvas.width : 0, vertical < 0 ? flipCanvas.height : 0);
  ctx.scale(horizon, vertical);
  ctx.drawImage(image, 0, 0, flipCanvas.width, flipCanvas.height);

  addSubCommand(batchCmd, changeAttribute(image, { 'xlink:href': flipCanvas.toDataURL() }));

  return batchCmd;
};

/**
 * Flip a single (non-group) element across `center`, given in the element's parent coordinate system.
 * Does not emit `changed`; callers batch that once for the whole operation.
 */
export const flipElement = async (
  elem: SVGGraphicsElement,
  center: Point,
  params: FlipParams,
): Promise<IBatchCommand> => {
  const { horizon, vertical } = params;
  const batchCmd = new history.BatchCommand('Flip Single Element');
  const angle = getRotationAngle(elem);

  // Mirroring negates rotation: bake the current transform in at 0°, then re-rotate by -angle.
  const oldTransform = elem.getAttribute('transform') ?? '';

  setRotationAngle(elem, 0);
  setStartTransform(oldTransform);

  // Absorbing a matrix changes the geometry as well as the transform. Restore
  // both together on undo, before putting the original rotation back.
  const baked = recalculateDimensions(elem);

  addSubCommand(batchCmd, baked);

  const beforeRotation = baked ? elem.getAttribute('transform') : oldTransform;

  setRotationAngle(elem, -angle);
  addSubCommand(batchCmd, new history.ChangeElementCommand(elem, { transform: beforeRotation }));

  const bbox = getBBox(elem);
  const cx = bbox.x + bbox.width / 2;
  const cy = bbox.y + bbox.height / 2;

  if (elem.tagName === 'image') {
    addSubCommand(batchCmd, await flipImage(elem as SVGImageElement, params));
  } else {
    addSubCommand(batchCmd, scaleFromPoint(elem, { x: cx, y: cy }, horizon, vertical));
  }

  // Then mirror the element's position across the shared center.
  const dx = horizon < 0 ? 2 * (center.x - cx) : 0;
  const dy = vertical < 0 ? 2 * (center.y - cy) : 0;

  addSubCommand(batchCmd, moveElements([dx], [dy], [elem], false, true));

  return batchCmd;
};

/**
 * Flip the selected elements across their own centers.
 * Groups are walked recursively: each leaf is flipped across the top-level center mapped into its own
 * coordinate system, and a rotated group has its rotation negated.
 */
export const flipSelectedElements = async (horizon = 1, vertical = 1): Promise<void> => {
  const selectedElements = selectionManager.getSelectedElements() as SVGGraphicsElement[];
  const batchCmd = new history.BatchCommand('Flip Elements');
  const params = { horizon, vertical };

  for (const elem of selectedElements) {
    // A shear is baked into path geometry on the first flip. Measure its
    // actual outline both before and after baking so the pivot stays fixed.
    const bbox = getBBox(elem, { useShapeBounds: true });
    const centers: Point[] = [{ x: bbox.x + bbox.width / 2, y: bbox.y + bbox.height / 2 }];
    // Read exceptional child frames before the first write. A group may
    // contain many styled children, and each pending edit invalidates layout.
    let frames: Map<SVGGraphicsElement, DOMMatrix> | undefined;

    if (elem.tagName === 'g') {
      for (const child of elem.querySelectorAll<SVGGraphicsElement>('[transform-origin],[style*="transform"]')) {
        if (!hasRenderedTransform(child) || !child.getScreenCTM) continue;

        frames ??= new Map();
        frames.set(child, renderedLocalMatrix(child));
      }
    }

    // `exitAngle` marks the second visit of a group, after all its children were flipped.
    const stack: Array<{ elem: SVGGraphicsElement; exitAngle?: number; exitTransform?: string }> = [{ elem }];

    while (stack.length > 0) {
      const { elem: current, exitAngle, exitTransform } = stack.pop()!;

      if (exitAngle !== undefined) {
        centers.pop();

        if (exitTransform) addSubCommand(batchCmd, changeAttribute(current, { transform: exitTransform }));
        else if (exitAngle !== 0) setRotationAngle(current, -exitAngle, { parentCmd: batchCmd });

        continue;
      }

      const frame = frames?.get(current);

      if (frame) {
        // Mirror the complete rendered mapping in the parent's frame. The
        // pivot is already included and cannot be applied again on the child.
        const { x, y } = centers[centers.length - 1];
        const mirror = `matrix(${horizon} 0 0 ${vertical} ${(1 - horizon) * x} ${(1 - vertical) * y})`;

        addSubCommand(batchCmd, changeAttribute(current, placementAttributes(current, mirror, frame)));
        continue;
      }

      // An ellipse is symmetric about both local axes. Reflect only its
      // rotation when it is the entire selection, including off-center pivots.
      if (
        current === elem &&
        (current.tagName === 'ellipse' || current.tagName === 'circle') &&
        horizon * vertical < 0
      ) {
        const reflected = reflectedRotation(current, centers[0]);

        if (reflected) {
          addSubCommand(batchCmd, changeAttribute(current, { transform: reflected }));
          continue;
        }
      }

      // an instance keeps its transform (docs/prd/symbol.md §5.2): it is mirrored as a whole,
      // since its children are rebuilt from the definition on every apply
      if (current.tagName !== 'g' || isSymbolInstance(current as Element)) {
        addSubCommand(batchCmd, await flipElement(current, centers[centers.length - 1], params));
        continue;
      }

      const angle = getRotationAngle(current);
      const reflected =
        current === elem && angle && horizon * vertical < 0 ? reflectedRotation(current, centers[0]) : undefined;

      if (angle !== 0) setRotationAngle(current, 0, { parentCmd: batchCmd });

      // A shear maps the parent's mirror axis to an oblique local line.
      // Reflect the entire mapping instead of flipping children on local axes.
      const list = getTransformList(current);
      const matrix = list?.numberOfItems ? svgedit.math.transformListToTransform(list).matrix : null;
      const center = centers[centers.length - 1];

      if (matrix && (matrix.b || matrix.c)) {
        const { a, b, c, d, e, f } = matrix;
        const values = [
          horizon * a,
          vertical * b,
          horizon * c,
          vertical * d,
          horizon * e + (1 - horizon) * center.x,
          vertical * f + (1 - vertical) * center.y,
        ];

        addSubCommand(batchCmd, changeAttribute(current, { transform: `matrix(${values.join(' ')})` }));

        if (angle) setRotationAngle(current, -angle, { parentCmd: batchCmd });

        continue;
      }

      stack.push({ elem: current, exitAngle: angle, exitTransform: reflected });
      centers.push(matrix ? svgedit.math.transformPoint(center.x, center.y, matrix.inverse()) : center);
      Array.from(current.children).forEach((child) => stack.push({ elem: child as SVGGraphicsElement }));
    }

    if (horizon * vertical < 0 && elem.getAttribute('data-tempgroup') === 'true') {
      reflectGroupAngles(Array.from(elem.children)).forEach(({ elem: member, oldAngles, oldIds }) => {
        addSubCommand(
          batchCmd,
          new history.ChangeElementCommand(member, { [GROUP_ANGLES_ATTR]: oldAngles, [GROUP_IDS_ATTR]: oldIds }),
        );
      });
    }

    const elemSelector = selector.getSelectorManager().requestSelector(elem);

    elemSelector?.resize();
    elemSelector?.show(selectedElements.length === 1);
  }

  undoManager.addCommandToHistory(batchCmd);
  svgCanvas.call('changed', selectedElements);
};

export default { flipElement, flipSelectedElements };
