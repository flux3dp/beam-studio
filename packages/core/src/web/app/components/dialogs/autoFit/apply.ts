/**
 * Apply auto fit result
 */
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { cloneElements } from '@core/app/svgedit/operations/clipboard';
import { moveElements } from '@core/app/svgedit/operations/move';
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

const apply = async (
  element: SVGElement,
  contours: AutoFitContour[],
  mainIdx: number,
  initDimension: ImageDimension,
  imageDimension: ImageDimension,
): Promise<void> => {
  const { height, rotation, width } = imageDimension;
  const batchCmd = new history.BatchCommand('AutoFit');

  // Scale and rotate element according to konva image dimension
  // TODO: svgCanvas.setSvgElemSize use selectedElement now, though it works now, it may cause problem in the future
  let cmd = svgCanvas.setSvgElemSize('width', width);

  if (cmd && !cmd.isEmpty()) {
    batchCmd.addSubCommand(cmd);
  }

  cmd = svgCanvas.setSvgElemSize('height', height);

  if (cmd && !cmd.isEmpty()) {
    batchCmd.addSubCommand(cmd);
  }

  setRotationAngle(element, rotation, { parentCmd: batchCmd });

  // move the element to the main contour
  const mainContour = contours[mainIdx];
  const [mx, my] = mainContour.center;
  const elemBBox = getBBox(element as SVGElement);
  const ex = elemBBox.x + elemBBox.width / 2;
  const ey = elemBBox.y + elemBBox.height / 2;

  // calculate the offset of konva image center to contour center
  const calculateOffset = () => {
    const { x: centerX, y: centerY } = calculateDimensionCenter(imageDimension);
    const { x: initCenterX, y: initCenterY } = calculateDimensionCenter(initDimension);

    return {
      offsetX: centerX - initCenterX,
      offsetY: centerY - initCenterY,
    };
  };
  const { offsetX, offsetY } = calculateOffset();

  moveElements([mx + offsetX - ex], [my + offsetY - ey], [element], false);

  const elemsToClone = selectionManager.getSelectedElements(true);
  const newElements = [...elemsToClone];
  const sources = elemsToClone.map((elem) => {
    const bbox = getBBox(elem as SVGElement);

    return {
      angle: getRotationAngle(elem),
      dx: bbox.x + bbox.width / 2 - mainContour.center[0],
      dy: bbox.y + bbox.height / 2 - mainContour.center[1],
    };
  });

  for (let j = 0; j < contours.length; j++) {
    if (j === mainIdx) continue;

    const contour = contours[j];
    const dAngle = contour.angle - mainContour.angle;
    const contourDx = contour.center[0] - mainContour.center[0];
    const contourDy = contour.center[1] - mainContour.center[1];
    const dxs = sources.map(({ dx, dy }) => contourDx + dx * Math.cos(dAngle) - dy * Math.sin(dAngle) - dx);
    const dys = sources.map(({ dx, dy }) => contourDy + dx * Math.sin(dAngle) + dy * Math.cos(dAngle) - dy);

    // One clone call per contour: the copies keep their layers and a cross-layer group comes out
    // as one new group. Cloned one by one, every copy would land in the current layer.
    const res = await cloneElements(elemsToClone, dxs, dys, {
      callChangOnMove: false,
      parentCmd: batchCmd,
      selectElement: false,
    });

    if (!res) continue;

    newElements.push(...(res.elems as SVGElement[]));
    // the copies come back in the order of their sources
    res.elems.forEach((newElem, i) => {
      let newAngle = (sources[i].angle + dAngle * (180 / Math.PI)) % 360;

      if (newAngle > 180) newAngle -= 360;

      setRotationAngle(newElem as SVGElement, newAngle);
    });
  }

  selectionManager.multiSelect(newElements);

  if (!batchCmd.isEmpty()) {
    undoManager.addCommandToHistory(batchCmd);
  }
};

export default apply;
