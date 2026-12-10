import { createElement } from 'react';

import constant from '@core/app/actions/beambox/constant';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import layoutConstants from '@core/app/constants/layout-constants';
import { setMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { keepFocusDuring } from '@core/app/stores/selectedElementStore';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import workareaManager from '@core/app/svgedit/workarea';
import updateElementColor from '@core/helpers/color/updateElementColor';
import i18n from '@core/helpers/i18n';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

export type KeyboardShape = 'ellipse' | 'rect';

/** (mm) the side of the shape's bounding box, the same in mm and inch documents */
export const KEYBOARD_SHAPE_SIZE_MM = 20;

export const LAYER_UNAVAILABLE_MESSAGE_KEY = 'keyboard-shape-layer-unavailable';

interface Box {
  maxX: number;
  maxY: number;
  minX: number;
  minY: number;
}

/** the part of the canvas the user can see, in document units (the rulers cover its top and left) */
const getVisibleBox = (): Box | null => {
  const workareaElem = document.getElementById('workarea');
  const svgcontent = document.getElementById('svgcontent');

  if (!workareaElem || !svgcontent) return null;

  const zoom = workareaManager.zoomRatio;
  const rulerWidth = useGlobalPreferenceStore.getState().show_rulers ? layoutConstants.rulerWidth : 0;
  const contentX = Number.parseFloat(svgcontent.getAttribute('x') ?? '0');
  const contentY = Number.parseFloat(svgcontent.getAttribute('y') ?? '0');
  const toDocX = (px: number) => (workareaElem.scrollLeft + px - contentX) / zoom;
  const toDocY = (px: number) => (workareaElem.scrollTop + px - contentY) / zoom;

  return {
    maxX: toDocX(workareaElem.clientWidth),
    maxY: toDocY(workareaElem.clientHeight),
    minX: toDocX(rulerWidth),
    minY: toDocY(rulerWidth),
  };
};

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/**
 * Where the shape goes: the centre of the visible part of the work area, with the whole shape kept
 * inside the work area. When none of the work area is in view, the view is fitted to the window
 * first and the shape goes in the middle.
 */
export const getKeyboardShapePlacement = (): { cx: number; cy: number; size: number } => {
  const { boundary } = workareaManager;
  const size = Math.min(
    KEYBOARD_SHAPE_SIZE_MM * constant.dpmm,
    boundary.maxX - boundary.minX,
    boundary.maxY - boundary.minY,
  );
  const visible = getVisibleBox();
  const shown = visible && {
    maxX: Math.min(visible.maxX, boundary.maxX),
    maxY: Math.min(visible.maxY, boundary.maxY),
    minX: Math.max(visible.minX, boundary.minX),
    minY: Math.max(visible.minY, boundary.minY),
  };
  let target: Box = boundary;

  if (shown && shown.maxX > shown.minX && shown.maxY > shown.minY) {
    target = shown;
  } else {
    workareaManager.resetView();
  }

  const half = size / 2;

  return {
    cx: clamp((target.minX + target.maxX) / 2, boundary.minX + half, boundary.maxX - half),
    cy: clamp((target.minY + target.maxY) / 2, boundary.minY + half, boundary.maxY - half),
    size,
  };
};

const isLayerEditable = (): boolean => {
  const layer = layerManager.getCurrentLayer();
  const group = layer?.getGroup();

  return Boolean(layer && group && layer.isVisible() && group.getAttribute('data-lock') !== 'true');
};

/**
 * Add a rectangle or an oval from the keyboard (the rectangle or oval tool armed, Enter on the
 * canvas): the same unfilled shape on the current layer that drawing with the pointer makes, 20 x 20
 * mm in the middle of the view, selected, as one undo step; the tool goes back to Select.
 * @returns whether a shape was added
 */
export const insertKeyboardShape = (shape: KeyboardShape): boolean => {
  if (!isLayerEditable()) {
    MessageCaller.openMessage({
      content: createElement('span', { role: 'alert' }, i18n.lang.beambox.svg_editor.shape_layer_unavailable),
      key: LAYER_UNAVAILABLE_MESSAGE_KEY,
      level: MessageLevel.WARNING,
    });

    return false;
  }

  const { cx, cy, size } = getKeyboardShapePlacement();
  const half = size / 2;
  // the attributes mouseDown gives a new rect / ellipse (svgedit/interaction/mouse/index.ts)
  const common = {
    fill: 'none',
    'fill-opacity': 0,
    id: svgCanvas.getNextId(),
    opacity: svgCanvas.getCurrentShape().opacity,
    stroke: '#000',
  };
  const element = svgCanvas.addSvgElementFromJson(
    shape === 'rect'
      ? {
          attr: { ...common, height: size, width: size, x: cx - half, y: cy - half },
          curStyles: false,
          element: 'rect',
        }
      : { attr: { ...common, cx, cy, rx: half, ry: half }, curStyles: false, element: 'ellipse' },
  ) as SVGElement;

  updateElementColor(element);
  // and what mouseUp does with a shape that is kept
  element.setAttribute('style', 'pointer-events:inherit');
  svgCanvas.cleanupElement(element);
  undoManager.addCommandToHistory(new history.InsertElementCommand(element));

  keepFocusDuring(() => {
    // one shape per Enter, also with continuous drawing on
    setMouseMode('select');
    selectionManager.selectOnly([element], true);
    svgCanvas.call('changed', [element]);
  });

  return true;
};

export default insertKeyboardShape;
