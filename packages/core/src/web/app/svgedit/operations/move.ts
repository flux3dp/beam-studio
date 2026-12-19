import history from '@core/app/svgedit/history/history';
import selector from '@core/app/svgedit/selector';
import workareaManager from '@core/app/svgedit/workarea';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import changeAttribute from '../history/changeAttribute';
import undoManager from '../history/undoManager';
import selectionManager from '../selection';
import { recalculateDimensions, setStartTransform } from '../transform/recalculate';
import {
  hasIndividualTransform,
  hasInlineGeometry,
  placementAttributes,
  renderedLocalMatrix,
} from '../utils/renderedLocalMatrix';

// TODO: decouple with svgcanvas

const { svgedit } = window;

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

export function moveElements(
  dx: number | number[],
  dy: number | number[],
  elems: Element[],
  undoable = true,
  noCall = false,
): IBatchCommand | null {
  // if single values, scale them to the zoom
  let zoomedX: number;
  let zoomedY: number;

  if (typeof dx === 'number' && typeof dy === 'number') {
    const currentZoom = workareaManager.zoomRatio;

    zoomedX = dx / currentZoom;
    zoomedY = dy / currentZoom;
  }

  const batchCmd = new history.BatchCommand('Move Elements');

  for (let i = elems.length; i >= 0; i -= 1) {
    const selected = elems[i];

    if (selected) {
      let x = 0;
      let y = 0;

      // dx and dy could be arrays
      if (typeof dx === 'number' && typeof dy === 'number') {
        x = zoomedX;
        y = zoomedY;
      } else {
        x = dx[i];
        y = dy[i];
      }

      // CSS overrides the transform attribute. Translate in the parent frame
      // ahead of that transform, leaving the authored transform-origin intact.
      const style = selected.hasAttribute('style') && (selected as SVGElement).style;

      if (style && hasIndividualTransform(style)) {
        if (!x && !y) continue;

        const element = selected as SVGElement;
        let matrix: DOMMatrix;

        try {
          matrix = renderedLocalMatrix(element);
        } catch {
          continue;
        }

        const command = changeAttribute(element, placementAttributes(element, `translate(${x} ${y})`, matrix));

        if (command) batchCmd.addSubCommand(command);

        continue;
      }

      if (style && style.transform && style.transform !== 'none') {
        if (!x && !y) continue;

        const original = selected.getAttribute('style');
        let transform: string;

        try {
          // Keep repeated nudges constant in size. Relative lengths need CSS
          // resolution, so leave them in the declaration if they cannot be parsed.
          transform = new DOMMatrix().translate(x, y).multiply(new DOMMatrix(style.transform)).toString();
        } catch {
          transform = `translate(${x}px, ${y}px) ${style.transform}`;
        }
        style.setProperty('transform', transform, style.getPropertyPriority('transform'));
        batchCmd.addSubCommand(new history.ChangeElementCommand(selected, { style: original }));
        continue;
      }

      // A user-space clip must move in the same coordinate system as its
      // owner. Baking a translation into the owner's x/y leaves the clip behind.
      if (
        selected.hasAttribute('clip-path') ||
        (style && (style.clipPath || hasInlineGeometry(selected as SVGElement)))
      ) {
        if (!x && !y) continue;

        const transform = `translate(${x} ${y}) ${selected.getAttribute('transform') ?? ''}`.trim();
        const command = changeAttribute(selected, { transform });

        if (command) batchCmd.addSubCommand(command);

        continue;
      }

      setStartTransform(selected.getAttribute('transform'));

      const svgroot = document.getElementById('svgroot') as unknown as SVGSVGElement;
      const xform = svgroot.createSVGTransform();
      const tlist = svgedit.transformlist.getTransformList(selected);

      xform.setTranslate(x, y);

      if (tlist.numberOfItems) {
        tlist.insertItemBefore(xform, 0);
      } else {
        tlist.appendItem(xform);
      }

      const cmd = recalculateDimensions(selected);

      if (cmd && !cmd.isEmpty() && (x !== 0 || y !== 0)) {
        batchCmd.addSubCommand(cmd);
      }
    }
  }

  if (!batchCmd.isEmpty()) {
    if (undoable) undoManager.addCommandToHistory(batchCmd);

    if (!noCall) svgCanvas.call('changed', elems);

    return batchCmd;
  }

  return null;
}

export function moveSelectedElements(
  dx: number | number[],
  dy: number | number[],
  undoable = true,
): IBatchCommand | null {
  // Record and notify once after all selectors have been resized.
  const selectedElements = selectionManager.getSelectedElements();
  const batchCmd = moveElements(dx, dy, selectedElements, false, true);
  const selectorManager = selector.getSelectorManager();

  selectedElements.forEach((elem: Element) => {
    selectorManager.requestSelector(elem)?.resize();
  });

  if (batchCmd && !batchCmd.isEmpty()) {
    if (undoable) {
      undoManager.addCommandToHistory(batchCmd);
    }

    svgCanvas.call('changed', selectedElements);

    return batchCmd;
  }

  return null;
}

export default {
  moveElements,
  moveSelectedElements,
};
