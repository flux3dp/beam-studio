import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { isBitmapUse } from '@core/app/svgedit/bitmapInstances/model';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { GROUP_IDS_ATTR, splitIntoUnits } from '../group/crossLayerGroup';
import changeAttribute from '../history/changeAttribute';
import history from '../history/history';
import undoManager from '../history/undoManager';
import selectionManager from '../selection';
import { setFitTextBBox } from '../text/fitText';
import { getIsVertical, isFitText } from '../text/textedit/getters';
import { hasSizeTransform } from '../transform/transformlist';
import { getBBox, getBBoxFromElements } from '../utils/getBBox';
import { placementAttributes, renderedLocalMatrix } from '../utils/renderedLocalMatrix';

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
    const units = elements.some((elem) => elem.hasAttribute(GROUP_IDS_ATTR)) ? splitIntoUnits(elements) : null;
    const measurements = (units ?? elements).map((unit) => {
      if (Array.isArray(unit) && unit.length > 1) {
        const box = getBBoxFromElements(unit as SVGGraphicsElement[], { ignoreRotation: false, useShapeBounds: true });

        return { box, members: unit };
      }

      const element = Array.isArray(unit) ? unit[0] : unit;

      // Match the dimension panel's unrotated frame, including existing vector scales.
      const vector = ['circle', 'ellipse', 'g', 'line', 'path', 'polygon', 'polyline', 'rect'].includes(
        element.tagName,
      );
      const rendered = vector && element.style?.transform ? renderedLocalMatrix(element) : undefined;
      const local =
        !rendered &&
        !(vector && hasSizeTransform(element)) &&
        (element.tagName !== 'use' || isBitmapUse(element)) &&
        element.tagName !== 'text';
      const box = getBBox(element, {
        ignoreTransform: local,
        localMatrix: rendered,
        useShapeBounds: vector,
      });

      return { box, element, local, rendered };
    });
    const target = measurements.reduce((largest, { box }) => Math.max(largest, box[axis]), 0);

    for (const { box, element, local, members, rendered } of measurements) {
      if (box[axis] <= 0 || box[axis] === target) continue;

      const factor = target / box[axis];

      if (members) {
        // Apply a single scale in canvas space. A local resize would move
        // each pivot independently and leave gaps between layers unchanged.
        const sx = axis === 'width' ? factor : 1;
        const sy = axis === 'height' ? factor : 1;
        const scale = `matrix(${sx} 0 0 ${sy} ${box.x * (1 - sx)} ${box.y * (1 - sy)})`;

        for (const member of members) {
          const original = member.getAttribute('transform');
          const cmd = changeAttribute(member, { transform: original ? `${scale} ${original}` : scale });

          if (cmd) batch.addSubCommand(cmd);
        }

        continue;
      }

      // A circle's dimension field is its radius, so resizing either axis changes the diameter.
      // Scaling only the dynamic axis of a text box rewraps the text at the
      // old constraint. Scale the constraint too so the line count stays fixed.
      const fitText = isFitText(element);
      const dynamicAxis = fitText && axis === (getIsVertical(element as SVGTextElement) ? 'width' : 'height');
      const proportional =
        dynamicAxis || element.tagName === 'circle' || element.getAttribute('data-ratiofixed') === 'true';

      if (rendered) {
        const sx = proportional || axis === 'width' ? factor : 1;
        const sy = proportional || axis === 'height' ? factor : 1;
        const prefix = 'matrix(' + [sx, 0, 0, sy, box.x * (1 - sx), box.y * (1 - sy)].join(' ') + ')';
        const cmd = changeAttribute(element, placementAttributes(element, prefix, rendered));

        if (cmd) batch.addSubCommand(cmd);

        continue;
      }

      const command = fitText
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
