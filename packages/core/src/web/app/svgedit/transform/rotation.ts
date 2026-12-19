import undoManager from '@core/app/svgedit/history/undoManager';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { changeAttribute } from '../history/changeAttribute';
import { handleHistoryActionOptions } from '../history/utils/handleHistoryActionOptions';
import { getBBox } from '../utils/getBBox';
import { placementAttributes, renderedLocalMatrix } from '../utils/renderedLocalMatrix';

import { getTransformList } from './transformlist';

let svgCanvas: ISVGCanvas;
let svgedit: any;

getSVGAsync(({ Canvas, Edit }) => {
  svgCanvas = Canvas;
  svgedit = Edit;
});

const getRotationAngleFromTransformList = (tlist: null | SVGTransformList, toRad = false): number => {
  if (!tlist) return 0;

  for (let i = 0; i < tlist.numberOfItems; i++) {
    const xform = tlist.getItem(i);

    if (xform.type === SVGTransform.SVG_TRANSFORM_ROTATE) {
      return toRad ? (xform.angle * Math.PI) / 180.0 : xform.angle;
    }
  }

  return 0;
};

export const getRotationAngle = (elem: SVGElement, toRad = false): number => {
  const tlist = getTransformList(elem as SVGGraphicsElement);

  return getRotationAngleFromTransformList(tlist, toRad);
};

export const setRotationAngle = (
  elem: SVGElement,
  value: number,
  { addToHistory = false, parentCmd }: { addToHistory?: boolean; parentCmd?: IBatchCommand } = {},
): void => {
  const oldTransform = elem.getAttribute('transform');
  const bbox = getBBox(elem, { ignoreTransform: true });
  const cx = bbox.x + bbox.width / 2;
  const cy = bbox.y + bbox.height / 2;
  const tlist = getTransformList(elem as SVGGraphicsElement);

  if (!tlist) return;

  // CSS transform takes precedence over the SVG attribute. Preserve its full
  // placement as a matrix beneath the editable rotation in one history step.
  if (elem.style?.transform || elem.style?.transformOrigin || elem.hasAttribute('transform-origin')) {
    const previous = elem.style?.transform ? 0 : getRotationAngleFromTransformList(tlist);

    if (value === previous) return;

    let matrix;

    try {
      matrix = renderedLocalMatrix(elem);
    } catch {
      return;
    }

    const { a, b, c, d, e, f } = matrix;
    const x = a * cx + c * cy + e;
    const y = b * cx + d * cy + f;
    // The rendered matrix already includes the pivot. Remove the old SVG
    // angle around the visible center before applying the edited angle.
    const frame = previous
      ? new DOMMatrix().translate(x, y).rotate(-previous).translate(-x, -y).multiply(matrix)
      : matrix;
    const rotation = value ? `rotate(${value} ${x} ${y})` : '';
    const cmd = changeAttribute(elem, placementAttributes(elem, rotation, frame));

    handleHistoryActionOptions(cmd, { addToHistory, parentCmd });

    return;
  }

  // Replace the same rotation that getRotationAngle reports, even after a translation.
  for (let i = 0; i < tlist.numberOfItems; i++) {
    if (tlist.getItem(i).type === SVGTransform.SVG_TRANSFORM_ROTATE) {
      tlist.removeItem(i);
      break;
    }
  }

  // find R_nc and insert it
  if (value !== 0) {
    const center = svgedit.math.transformPoint(cx, cy, svgedit.math.transformListToTransform(tlist).matrix);
    const svgroot = document.getElementById('svgroot') as unknown as SVGSVGElement;
    const rotationNc = svgroot.createSVGTransform();

    rotationNc.setRotate(value, center.x, center.y);

    if (tlist.numberOfItems) tlist.insertItemBefore(rotationNc, 0);
    else tlist.appendItem(rotationNc);
  } else if (tlist.numberOfItems === 0) {
    elem.removeAttribute('transform');
  }

  if (parentCmd || addToHistory) {
    let cmd: IBatchCommand | null = null;

    if (elem.getAttribute('data-tempgroup') === 'true') {
      cmd = svgCanvas.pushGroupProperties(elem as SVGGElement, true);
    } else {
      const newTransform = elem.getAttribute('transform') ?? '';

      if (oldTransform) {
        elem.setAttribute('transform', oldTransform);
      } else {
        elem.removeAttribute('transform');
      }

      undoManager.beginUndoableChange('transform', [elem]);
      svgCanvas.changeSelectedAttributeNoUndo('transform', newTransform ?? undefined, [elem]);
      cmd = undoManager.finishUndoableChange();
    }

    handleHistoryActionOptions(cmd, { addToHistory, parentCmd });
  }
};

export default {
  getRotationAngle,
  getRotationAngleFromTransformList,
  setRotationAngle,
};
