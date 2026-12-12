import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { isBitmapUse } from '@core/app/svgedit/bitmapInstances/model';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import history from '../history/history';
import undoManager from '../history/undoManager';
import selectionManager from '../selection';
import { setFitTextBBox } from '../text/fitText';
import { isFitText } from '../text/textedit/getters';
import { getBBox } from '../utils/getBBox';

import { scaleFromPoint } from './scaleFromPoint';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

export function makeSameSize(axis: 'height' | 'width'): void {
  if (useCanvasStore.getState().mode !== CanvasMode.Draw || isInnerEngravingActive()) return;

  const elements = selectionManager.getSelectedElements(true);

  if (elements.length < 2) return;

  const batch = new history.BatchCommand(`Make same ${axis}`);

  try {
    const measurements = elements.map((element) => {
      // Text and symbols have their own dimension-panel measurement (including data-xform).
      const local = (element.tagName !== 'use' || isBitmapUse(element)) && element.tagName !== 'text';
      const box = getBBox(element, { ignoreTransform: local });

      return { box, element, local };
    });
    const target = measurements.reduce((largest, { box }) => Math.max(largest, box[axis]), 0);

    for (const { box, element, local } of measurements) {
      if (box[axis] <= 0 || box[axis] === target) continue;

      const factor = target / box[axis];
      // A circle's dimension field is its radius, so resizing either axis changes the diameter.
      const proportional = element.tagName === 'circle' || element.getAttribute('data-ratiofixed') === 'true';
      const command = isFitText(element)
        ? setFitTextBBox(
            element as SVGTextElement,
            proportional ? { height: box.height * factor, width: box.width * factor } : { [axis]: target },
            { addToHistory: false, oldBBox: box },
          )
        : scaleFromPoint(
            element,
            box,
            proportional || axis === 'width' ? factor : 1,
            proportional || axis === 'height' ? factor : 1,
            local,
          );

      if (command) batch.addSubCommand(command);
    }

    if (!batch.isEmpty()) undoManager.addCommandToHistory(batch);
  } catch (error) {
    batch.unapply();
    throw error;
  } finally {
    selectionManager.tempGroupSelectedElements();
  }

  if (!batch.isEmpty()) svgCanvas.call('changed', elements);
}
