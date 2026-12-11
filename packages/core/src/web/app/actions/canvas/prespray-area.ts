import { round } from 'remeda';

import constant from '@core/app/actions/beambox/constant';
import { getAddOnInfo } from '@core/app/constants/addOn';
import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import NS from '@core/app/constants/namespaces';
import { getSupportedModules } from '@core/app/constants/workarea-constants';
import printIconSource from '@core/app/icons/layer-panel/print.svg?raw';
import presprayIconUrl from '@core/app/icons/prespray.svg?url';
import { useDocumentStore } from '@core/app/stores/documentStore';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import workareaManager from '@core/app/svgedit/workarea';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import i18n from '@core/helpers/i18n';
import { hasModuleLayer } from '@core/helpers/layer-module/layer-module-helper';

let presprayAreaImage: SVGImageElement; // For PRINTER mode
let presprayArea4CContainer: SVGGElement; // For PRINTER_4C mode (group with rect + print icon + text)
let presprayArea4CIcon: null | SVGSVGElement = null;
let currentMode: LayerModuleType | null = null;

const areaWidth = 300;
const areaHeight = 300;
const areaWidth4C = 103;

// the nozzle refresh area's print icon (PRINTER_4C), drawn from the layer list's print icon
const area4CColor = '#0080c7';
const labelFontSize = 72;
// the icon's square box spans the area's width; the drawing's own padding parts it from the label
const iconBoxSize = areaWidth4C;
// the icon's lines are drawn heavier, to stand beside the bold label, and never thinner than this on screen
const iconStrokeWeight = 1.5;
const minIconStrokePx = 1.5;
const iconStrokeWidths = new Map<Element, number>();
let iconUnitsPerGridUnit = 1;

/**
 * Copies print.svg into the canvas as a nested <svg>, in the area's blue. Fixed fill and stroke colours
 * are moved to `currentColor`, so a drawing with hard-coded colours follows `color` as well.
 */
const createPrintIcon = (): null | SVGSVGElement => {
  const source = new DOMParser().parseFromString(printIconSource, 'image/svg+xml').documentElement;

  if (source.tagName.toLowerCase() !== 'svg') return null;

  const icon = document.importNode(source, true) as unknown as SVGSVGElement;
  const viewBoxWidth = Number((icon.getAttribute('viewBox') ?? '').split(/[\s,]+/)[2]) || 24;

  icon.setAttribute('id', 'presprayAreaIcon');
  icon.setAttribute('width', iconBoxSize.toString());
  icon.setAttribute('height', iconBoxSize.toString());
  icon.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  icon.setAttribute('color', area4CColor);
  // decoration only: the area under it takes the pointer, so it stays draggable
  icon.setAttribute('pointer-events', 'none');
  icon.setAttribute('aria-hidden', 'true');

  [icon, ...Array.from(icon.querySelectorAll('*'))].forEach((elem) => {
    ['fill', 'stroke'].forEach((attr) => {
      const value = elem.getAttribute(attr);

      if (value && value !== 'none' && value !== 'currentColor') elem.setAttribute(attr, 'currentColor');
    });
  });

  iconUnitsPerGridUnit = iconBoxSize / viewBoxWidth;
  iconStrokeWidths.clear();
  Array.from(icon.querySelectorAll('[stroke-width]')).forEach((elem) => {
    iconStrokeWidths.set(elem, Number.parseFloat(elem.getAttribute('stroke-width')!) || 1);
  });

  // SVG's default line width, for a drawing that sets none of its own
  if (iconStrokeWidths.size === 0) {
    iconStrokeWidths.set(icon, Number.parseFloat(icon.getAttribute('stroke-width') ?? '') || 1);
  }

  return icon;
};

const updateIconStroke = (): void => {
  const zoom = workareaManager.zoomRatio || 1;
  // the thinnest line, in the icon's own grid units, that still reads at this zoom
  const minWidth = minIconStrokePx / (zoom * iconUnitsPerGridUnit);

  iconStrokeWidths.forEach((width, elem) => {
    elem.setAttribute('stroke-width', round(Math.max(width * iconStrokeWeight, minWidth), 2).toString());
  });
};

/** The label's length along the area: measured once it is shown, estimated while it is hidden. */
const getLabelLength = (text: SVGTextElement): number => {
  const measured = typeof text.getComputedTextLength === 'function' ? text.getComputedTextLength() : 0;

  if (measured > 0) return measured;

  // CJK characters are about 1 em wide, bold Latin ones about 0.6 em
  return Array.from(text.textContent ?? '').reduce(
    (length, char) => length + labelFontSize * (/[\u2E80-\u9FFF\uAC00-\uD7AF\uFF00-\uFFEF]/.test(char) ? 1 : 0.6),
    0,
  );
};

/** Stacks the print icon above the label and centres the pair along the area's height. */
const layoutArea4CLabel = (): void => {
  const rect = presprayArea4CContainer?.querySelector('rect');
  const text = presprayArea4CContainer?.querySelector('text');

  if (!rect || !text) return;

  const centerY = workareaManager.minY + workareaManager.height / 2;

  if (!presprayArea4CIcon) {
    text.setAttribute('y', centerY.toString());

    return;
  }

  const labelLength = getLabelLength(text);
  const top = centerY - (iconBoxSize + labelLength) / 2;

  presprayArea4CIcon.setAttribute('x', rect.getAttribute('x') ?? '0');
  presprayArea4CIcon.setAttribute('y', round(top, 2).toString());
  text.setAttribute('y', round(top + iconBoxSize + labelLength / 2, 2).toString());
};

const getPresprayMode = (): LayerModuleType | null => {
  if (
    hasModuleLayer([LayerModule.PRINTER_4C], { checkVisible: true }) &&
    useDocumentStore.getState()['enable-4c-prespray-area']
  ) {
    return LayerModule.PRINTER_4C;
  }

  if (hasModuleLayer([LayerModule.PRINTER], { checkVisible: true })) return LayerModule.PRINTER;

  return null;
};
const canvasEvents = eventEmitterFactory.createEventEmitter('canvas');

const updateDimensions = (): void => {
  const workarea = workareaManager.model;

  if (getSupportedModules(workarea).includes(LayerModule.PRINTER_4C)) {
    if (presprayArea4CContainer) {
      const rect = presprayArea4CContainer.querySelector('rect');

      rect?.setAttribute('y', workareaManager.minY.toString());
      rect?.setAttribute('height', workareaManager.height.toString());
      // the label and its icon stay centred along the new height
      layoutArea4CLabel();
    }
  }
};

canvasEvents.on('canvas-change', updateDimensions);
canvasEvents.on('zoom-changed', updateIconStroke);

const constrainPresprayArea = (): void => {
  // Use drag(0, 0) with endDrag to trigger position constraint
  startDrag();
  drag(0, 0);
  // Y constraint for PRINTER_4C
  updateDimensions();
};

canvasEvents.on('boundary-updated', constrainPresprayArea);

const togglePresprayArea = (): void => {
  const { model } = workareaManager;

  currentMode = getPresprayMode();

  const { 'enable-job-origin': enableJobOrigin, rotary_mode: rotaryMode } = useDocumentStore.getState();
  const hasJobOrigin = enableJobOrigin && getAddOnInfo(model).jobOrigin;
  const shouldShow =
    currentMode === LayerModule.PRINTER_4C || (currentMode === LayerModule.PRINTER && !(rotaryMode && !hasJobOrigin));

  // Hide both elements first
  presprayAreaImage?.setAttribute('display', 'none');
  presprayArea4CContainer?.setAttribute('display', 'none');

  if (shouldShow) {
    constrainPresprayArea();

    if (currentMode === LayerModule.PRINTER) {
      presprayAreaImage?.removeAttribute('display');
    } else if (currentMode === LayerModule.PRINTER_4C) {
      presprayArea4CContainer?.removeAttribute('display');
      // the label can be measured only once it is shown
      layoutArea4CLabel();
    }
  }
};

useDocumentStore.subscribe(
  (state) => [state['enable-4c-prespray-area'], state['enable-job-origin'], state.rotary_mode],
  () => togglePresprayArea(),
);

const getPosition = (mm = false): { h: number; w: number; x: number; y: number } => {
  let [pxX, pxY, pxW, pxH] = [0, 0, 0, 0];

  if (currentMode === LayerModule.PRINTER_4C) {
    const rect = presprayArea4CContainer?.querySelector('rect');

    if (rect) {
      pxX = Number.parseInt(rect.getAttribute('x') ?? '0', 10);
      pxW = areaWidth4C;
    }
  } else if (currentMode === LayerModule.PRINTER) {
    pxX = Number.parseInt(presprayAreaImage?.getAttribute('x') ?? '0', 10);
    pxY = Number.parseInt(presprayAreaImage?.getAttribute('y') ?? '0', 10);
    pxW = areaWidth;
    pxH = areaHeight;
  }

  if (!mm) return { h: pxH, w: pxW, x: pxX, y: pxY };

  const { dpmm } = constant;

  return {
    h: round(pxH / dpmm, 2),
    w: round(pxW / dpmm, 2),
    x: round(pxX / dpmm, 2),
    y: round(pxY / dpmm, 2),
  };
};

const generatePresprayArea = (): void => {
  const fixedSizeSvg = document.getElementById('fixedSizeSvg');

  // Create PRINTER image element
  if (!fixedSizeSvg!.querySelector('#presprayAreaImage')) {
    presprayAreaImage = document.createElementNS(NS.SVG, 'image') as SVGImageElement;
    presprayAreaImage.setAttribute('id', 'presprayAreaImage');
    presprayAreaImage.setAttribute('x', '4000');
    presprayAreaImage.setAttribute('y', '2400');
    presprayAreaImage.setAttribute('width', areaWidth.toString());
    presprayAreaImage.setAttribute('height', areaHeight.toString());
    presprayAreaImage.setAttribute('href', presprayIconUrl);
    presprayAreaImage.setAttribute('style', 'cursor:move;');

    const imageTitle = document.createElementNS(NS.SVG, 'title');

    imageTitle.textContent = i18n.lang.editor.prespray_area;
    presprayAreaImage.appendChild(imageTitle);
    fixedSizeSvg?.appendChild(presprayAreaImage);
  }

  // Create PRINTER_4C rect element
  if (!fixedSizeSvg!.querySelector('#presprayAreaRect')) {
    presprayArea4CContainer = document.createElementNS(NS.SVG, 'g') as SVGGElement;
    presprayArea4CContainer.setAttribute('id', 'presprayAreaRect');
    presprayArea4CContainer.setAttribute('style', 'cursor:move;');

    // Create rectangle
    const rect = document.createElementNS(NS.SVG, 'rect');
    const x = 0; // Start at the left edge of the work area

    rect.setAttribute('x', x.toString());
    rect.setAttribute('y', workareaManager.minY.toString());
    rect.setAttribute('width', areaWidth4C.toString());
    rect.setAttribute('height', workareaManager.height.toString());
    rect.setAttribute('fill', '#91afdc');
    rect.setAttribute('fill-opacity', '0.5');
    rect.setAttribute('stroke', area4CColor);
    rect.setAttribute('stroke-width', '2');

    // Create text
    const text = document.createElementNS(NS.SVG, 'text');

    text.setAttribute('x', (x + areaWidth4C / 2).toString());
    text.setAttribute('y', (workareaManager.minY + workareaManager.height / 2).toString());
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('dominant-baseline', 'middle');
    text.setAttribute('font-size', labelFontSize.toString());
    text.setAttribute('font-weight', 'bold');
    text.setAttribute('fill', area4CColor);
    text.style.transformBox = 'fill-box';
    text.style.transformOrigin = 'center';
    text.style.rotate = '90deg';
    text.textContent = i18n.lang.editor.nozzle_refresh_area;

    presprayArea4CIcon = createPrintIcon();
    presprayArea4CContainer.appendChild(rect);

    if (presprayArea4CIcon) {
      presprayArea4CIcon.setAttribute('x', x.toString());
      presprayArea4CContainer.appendChild(presprayArea4CIcon);
      updateIconStroke();
    }

    presprayArea4CContainer.appendChild(text);
    fixedSizeSvg?.appendChild(presprayArea4CContainer);
    layoutArea4CLabel();
  }

  togglePresprayArea();
};

const checkMouseTarget = (mouseTarget: Element): boolean => {
  if (!currentMode) return false;

  return Boolean(
    mouseTarget === presprayAreaImage ||
      mouseTarget === presprayArea4CContainer ||
      presprayArea4CContainer?.contains(mouseTarget),
  );
};
let startX = 0;
let startY = 0;

const startDrag = (): void => {
  const { x, y } = getPosition();

  startX = x;
  startY = y;
};

const drag = (dx: number, dy: number): void => {
  requestAnimationFrame(() => {
    const {
      boundary: { maxX, maxY, minX, minY },
    } = workareaManager;

    if (currentMode === LayerModule.PRINTER_4C) {
      // Horizontal movement only for PRINTER_4C
      const newX = Math.min(Math.max(minX, startX + dx), maxX - areaWidth4C);
      const rect = presprayArea4CContainer?.querySelector('rect');
      const text = presprayArea4CContainer?.querySelector('text');

      rect?.setAttribute('x', newX.toFixed(0));
      text?.setAttribute('x', (newX + areaWidth4C / 2).toFixed(0));
      presprayArea4CIcon?.setAttribute('x', newX.toFixed(0));
    } else {
      // Free movement for PRINTER
      const newX = Math.min(Math.max(minX, startX + dx), maxX - areaWidth);
      const newY = Math.min(Math.max(minY, startY + dy), maxY - areaHeight);

      presprayAreaImage.setAttribute('x', newX.toFixed(0));
      presprayAreaImage.setAttribute('y', newY.toFixed(0));
    }
  });
};

const endDrag = (): void => {
  if (currentMode === LayerModule.PRINTER) {
    const cmd = new history.ChangeElementCommand(presprayAreaImage, { x: startX, y: startY }, 'Drag Prespray Area');

    undoManager.addCommandToHistory(cmd);
  } else if (currentMode === LayerModule.PRINTER_4C) {
    const cmd = new history.BatchCommand('Drag Prespray Area');
    const rect = presprayArea4CContainer?.querySelector('rect');
    const text = presprayArea4CContainer?.querySelector('text');

    if (rect) cmd.addSubCommand(new history.ChangeElementCommand(rect, { x: startX }));

    if (text) {
      cmd.addSubCommand(new history.ChangeElementCommand(text, { x: startX + areaWidth4C / 2 }));
    }

    if (presprayArea4CIcon) cmd.addSubCommand(new history.ChangeElementCommand(presprayArea4CIcon, { x: startX }));

    undoManager.addCommandToHistory(cmd);
  }
};

export default {
  checkMouseTarget,
  drag,
  endDrag,
  generatePresprayArea,
  getPosition,
  startDrag,
  togglePresprayArea,
};
