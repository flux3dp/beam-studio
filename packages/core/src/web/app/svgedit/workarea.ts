import { shallow } from 'zustand/shallow';

import constant from '@core/app/actions/beambox/constant';
import { getAddOnInfo } from '@core/app/constants/addOn';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import rotaryConstants, { getPromarkRotaryConstants } from '@core/app/constants/rotary-constants';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { workareaConstants } from '@core/app/constants/workarea-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { getAutoFeeder, getPassThrough } from '@core/helpers/addOn';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import type { DocumentState } from '@core/interfaces/Preference';

const canvasEvents = eventEmitterFactory.createEventEmitter('canvas');
const zoomBlockEventEmitter = eventEmitterFactory.createEventEmitter('zoom-block');

/* eslint-disable perfectionist/sort-enums */
export const enum ExpansionType {
  ROTARY = 1,
  PASS_THROUGH = 2,
  AUTO_FEEDER = 3,
  MODULE = 4,
}
/* eslint-enable perfectionist/sort-enums */

/** The document values the work area size depends on */
export type WorkareaDocumentState = Pick<
  DocumentState,
  | 'auto-feeder'
  | 'auto-feeder-height'
  | 'borderless'
  | 'customized-dimension'
  | 'enable-4c'
  | 'extend-rotary-workarea'
  | 'pass-through'
  | 'pass-through-height'
  | 'rotary_mode'
>;

/**
 * Whether the canvas grows by the model's top expansion: the strip above the laser origin that only
 * the printing head reaches (beamo II, y = 0 … −40 mm). Shown only while the document has printing
 * switched on and the model offers it here, never in rotary mode. Artwork keeps its machine
 * coordinates either way; with the strip hidden, anything in it simply lies above the work area.
 */
export const isTopExpansionShown = (
  model: WorkAreaModel,
  state: Pick<WorkareaDocumentState, 'enable-4c' | 'rotary_mode'>,
): boolean => {
  const { supportedModules, topExpansion } = workareaConstants[model] || workareaConstants.fbm1;

  return Boolean(
    topExpansion && !state.rotary_mode && state['enable-4c'] && supportedModules?.includes(LayerModule.PRINTER_4C),
  );
};

export interface WorkareaBoundary {
  maxX: number;
  maxY: number;
  minX: number;
  minY: number;
}

export interface WorkareaLayout {
  boundary: WorkareaBoundary;
  /** [top, bottom] in px */
  expansion: number[];
  expansionType?: ExpansionType;
  /** (px) total height including expansion */
  height: number;
  /** (px) top expansion the canvas hides but tasks still include, see getWorkareaLayout */
  hiddenTop: number;
  /** (px) height without expansion */
  modelHeight: number;
  /** (px) */
  width: number;
}

/**
 * The size of a work area for the given document values, without reading the document store, so a
 * draft (e.g. unsaved Document Settings) can be measured the same way the canvas is laid out.
 */
export const getWorkareaLayout = (model: WorkAreaModel, state: WorkareaDocumentState): WorkareaLayout => {
  const isRotaryMode = state.rotary_mode;
  const rotaryExtended = isRotaryMode && state['extend-rotary-workarea'];
  const addOnInfo = getAddOnInfo(model);
  const values = { borderless: Boolean(state.borderless) };
  const passThroughMode = getPassThrough({ addOnInfo, values: { ...values, 'pass-through': !!state['pass-through'] } });
  const autoFeeder = getAutoFeeder({ addOnInfo, values: { ...values, 'auto-feeder': !!state['auto-feeder'] } });
  // same as getWorkarea, with the customized dimension taken from the given state
  const workarea = workareaConstants[model] || workareaConstants.fbm1;
  let { pxHeight, pxWidth } = workarea;

  if (workarea.dimensionCustomizable) {
    const { height = workarea.height, width = workarea.width } = state['customized-dimension']?.[model] || {};

    pxHeight = height * constant.dpmm;
    pxWidth = width * constant.dpmm;
  }

  const width = pxWidth;
  let height = workarea.pxDisplayHeight ?? pxHeight;
  const modelHeight = height;
  let expansion = [0, 0];
  let expansionType: ExpansionType | undefined = undefined;
  let hiddenTop = 0;

  const { dpmm } = constant;
  const rotaryConstant =
    model === 'fpm1' ? getPromarkRotaryConstants(state['customized-dimension']?.fpm1?.height) : rotaryConstants[model];

  if (rotaryExtended && rotaryConstant) {
    const { boundary, maxHeight } = rotaryConstant;
    const [, upperBound] = boundary ? [boundary[0] * dpmm, boundary[1] * dpmm] : [0, height];
    const pxMaxHeight = maxHeight * dpmm;

    // currently only extend in positive direction
    // expansion = [pxMaxHeight - lowerBound, pxMaxHeight - (height - upperBound)];
    expansion = [0, pxMaxHeight - (height - upperBound)];
    height += expansion[1];
    expansionType = ExpansionType.ROTARY;
  } else if (passThroughMode) {
    const passThroughHeight = state['pass-through-height'];

    if (passThroughHeight && passThroughHeight * dpmm > height) {
      const extra = passThroughHeight * dpmm - height;

      expansion = [0, extra];
      height += extra;
      expansionType = ExpansionType.PASS_THROUGH;
    }
  } else if (autoFeeder) {
    const autoFeederHeight = state['auto-feeder-height'];

    if (autoFeederHeight && autoFeederHeight * dpmm > height) {
      const extra = autoFeederHeight * dpmm - height;

      expansion = [0, extra];
      height += extra;
      expansionType = ExpansionType.AUTO_FEEDER;
    }
  } else if (workarea.topExpansion && isTopExpansionShown(model, state)) {
    expansion = [workarea.topExpansion, 0];
    height += workarea.topExpansion;
    expansionType = ExpansionType.MODULE;
  } else if (workarea.topExpansion && !isRotaryMode) {
    // fluxclient and Swiftray module boundaries assume the strip is always part of the task
    hiddenTop = workarea.topExpansion;
  }

  const minY = -expansion[0];
  const maxY = height - expansion[0];

  return {
    boundary: { maxX: width, maxY, minX: 0, minY },
    expansion,
    expansionType,
    height,
    hiddenTop,
    modelHeight,
    width,
  };
};

export const getWorkareaBoundary = (model: WorkAreaModel, state: WorkareaDocumentState): WorkareaBoundary =>
  getWorkareaLayout(model, state).boundary;

/** Screen-space bounds shared by Fit and selection clearance when canvas chrome changes size. */
export const getCanvasViewport = (container: HTMLElement) => {
  const bounds = container.getBoundingClientRect();
  const left = bounds.left + (container.querySelector('#ruler_y')?.getBoundingClientRect().width ?? 0);
  const top = bounds.top + (container.querySelector('#ruler_x')?.getBoundingClientRect().height ?? 0);
  const right = bounds.left + container.clientWidth;
  let bottom = bounds.top + container.clientHeight;

  for (const obstacle of container.querySelectorAll('[data-canvas-obstacle]')) {
    const rect = obstacle.getBoundingClientRect();

    if (rect.width && rect.height) bottom = Math.min(bottom, rect.top);
  }

  return { bottom, left, right, top };
};

class WorkareaManager {
  model: WorkAreaModel = 'fbm1';
  /**
   * (px) The width of the work area
   */
  width = 3000;
  /**
   * (px) Total height of the work area with expansion
   */
  height = 2100;
  /**
   * (px) The height of the work area without expansion; including fixed bottom expansion for modules
   */
  modelHeight = 2100;
  /**
   * (px) The minimum Y coordinate of the work area
   */
  minY = 0;
  /**
   * (px) The maximum Y coordinate of the work area
   */
  maxY = 2100;
  /**
   * (px) The boundary of the work area, used for alignment
   */
  boundary = { maxX: 3000, maxY: 2100, minX: 0, minY: 0 };
  private hiddenTop = 0;

  /** (px) minY of the frame tasks are exported in; includes a top expansion the canvas hides */
  get taskMinY(): number {
    return this.minY - this.hiddenTop;
  }

  /** (px) height of the frame tasks are exported in */
  get taskHeight(): number {
    return this.height + this.hiddenTop;
  }

  zoomRatio = 1;
  canvasExpansion = 3; // extra space
  expansion: number[] = [0, 0]; // [top, bottom] in pixel
  expansionType?: ExpansionType;
  lastZoomIn = 0;

  init(model: WorkAreaModel): void {
    this.setWorkarea(model);
    useDocumentStore.subscribe(
      (state) => [
        state.workarea,
        // used in getWorkarea
        state['customized-dimension'],
        state.rotary_mode,
        // used in getAddOnInfo
        state.borderless,
        state['extend-rotary-workarea'],
        // used in getAddOnInfo
        state['pass-through'],
        state['pass-through-height'],
        // used in getAddOnInfo
        state['auto-feeder'],
        state['auto-feeder-height'],
        // the printing band: switching printing on a model without one leaves the canvas alone
        isTopExpansionShown(state.workarea, state),
      ],
      ([newWorkarea]) => {
        this.setWorkarea(newWorkarea as WorkAreaModel);
        this.resetView();
      },
      { equalityFn: shallow },
    );
  }

  setWorkarea(model: WorkAreaModel): void {
    const layout = getWorkareaLayout(model, useDocumentStore.getState());
    const modelChanged = this.model !== model;

    this.model = model;
    this.width = layout.width;
    this.height = layout.height;
    this.modelHeight = layout.modelHeight;
    this.hiddenTop = layout.hiddenTop;
    this.expansion = layout.expansion;
    this.expansionType = layout.expansionType;
    this.minY = layout.boundary.minY;
    this.maxY = layout.boundary.maxY;
    this.boundary.maxY = layout.boundary.maxY;
    this.boundary.minY = layout.boundary.minY;
    this.boundary.maxX = layout.boundary.maxX;
    this.boundary.minX = layout.boundary.minX;

    const svgcontent = document.getElementById('svgcontent');
    const fixedSizeSvg = document.getElementById('fixedSizeSvg');
    const previewSvg = document.getElementById('previewSvg');
    const viewBox = `0 0 ${this.width} ${this.height}`;

    svgcontent?.setAttribute('viewBox', viewBox);
    fixedSizeSvg?.setAttribute('viewBox', viewBox);
    previewSvg?.setAttribute('viewBox', `0 0 ${this.width} ${this.modelHeight}`);
    this.zoom(this.zoomRatio);
    canvasEvents.emit('canvas-change');

    if (modelChanged) canvasEvents.emit('model-changed', model);
  }

  zoom(zoomRatio: number, staticPoint?: { x: number; y: number }): void {
    const svgroot = document.getElementById('svgroot');
    const svgCanvas = document.getElementById('svgcanvas');
    const workareaElem = document.getElementById('workarea');

    if (!svgroot || !svgCanvas || !workareaElem) {
      return;
    }

    const targetZoom = Math.max(0.05, zoomRatio);
    const oldZoomRatio = this.zoomRatio;

    this.zoomRatio = targetZoom;
    svgCanvas.style.setProperty('--beam-dash-zoom', String(targetZoom));

    const w = this.width * targetZoom;
    const h = this.height * targetZoom;
    const rootW = w * this.canvasExpansion;
    const rootH = h * this.canvasExpansion;
    const expansionRatio = (this.canvasExpansion - 1) / 2;
    const x = (this.width * targetZoom * expansionRatio).toString();
    const y = (this.height * targetZoom * expansionRatio).toString();
    const strW = w.toString();
    const strH = h.toString();
    const modelH = (this.modelHeight * targetZoom).toString();

    svgroot.setAttribute('x', x);
    svgroot.setAttribute('y', y);
    svgroot.setAttribute('width', rootW.toString());
    svgroot.setAttribute('height', rootH.toString());

    if (svgCanvas && workareaElem) {
      svgCanvas.style.width = `${Math.max(workareaElem.clientWidth, rootW)}px`;
      svgCanvas.style.height = `${Math.max(workareaElem.clientHeight, rootH)}px`;
    }

    const canvasBackground = document.getElementById('canvasBackground');

    if (canvasBackground) {
      canvasBackground.setAttribute('x', x);
      canvasBackground.setAttribute('y', y);
      canvasBackground.setAttribute('width', strW);
      canvasBackground.setAttribute('height', strH);
    }

    const canvasBackgroundRect = document.getElementById('canvasBackgroundRect');
    const yOffset = this.minY * targetZoom * expansionRatio;

    canvasBackgroundRect?.setAttribute('y', yOffset.toString());

    const previewSvg = document.getElementById('previewSvg');

    if (previewSvg) {
      previewSvg.setAttribute('width', strW);
      previewSvg.setAttribute('height', modelH);
    }

    const svgcontent = document.getElementById('svgcontent');

    if (svgcontent) {
      svgcontent.setAttribute('x', x);
      svgcontent.setAttribute('y', y);
      svgcontent.setAttribute('width', strW);
      svgcontent.setAttribute('height', strH);
    }

    if (workareaElem) {
      staticPoint = staticPoint ?? { x: workareaElem.clientWidth / 2, y: workareaElem.clientHeight / 2 };

      const oldScroll = { x: workareaElem.scrollLeft, y: workareaElem.scrollTop };
      const zoomChanged = targetZoom / oldZoomRatio;

      workareaElem.scrollLeft = (oldScroll.x + staticPoint.x) * zoomChanged - staticPoint.x;
      workareaElem.scrollTop = (oldScroll.y + staticPoint.y) * zoomChanged - staticPoint.y;
    }

    canvasEvents.emit('zoom-changed', targetZoom, oldZoomRatio);
    zoomBlockEventEmitter.emit('UPDATE_ZOOM_BLOCK');
  }

  zoomIn = (ratio = 1.1): void => {
    const now = Date.now();

    if (now - this.lastZoomIn > 10) {
      this.zoom(this.zoomRatio * ratio);
      this.lastZoomIn = now;
    }
  };

  zoomOut = (ratio = 1.1): void => {
    this.zoom(this.zoomRatio / ratio);
  };

  private pendingFit?: ResizeObserver;

  resetView = () => {
    const workArea = document.getElementById('workarea');
    const container = document.getElementById('workarea-container');
    const background = document.getElementById('canvasBackground');

    if (!container || !background || !workArea) {
      setTimeout(() => this.resetView(), 100);

      return;
    }

    const { height, minY, width } = this;
    const bounds = container.getBoundingClientRect();
    const viewport = getCanvasViewport(container);
    const containerWidth = viewport.right - viewport.left;
    const containerHeight = viewport.bottom - viewport.top;

    if (!container.clientWidth || !container.clientHeight) {
      if (!this.pendingFit && typeof ResizeObserver !== 'undefined') {
        this.pendingFit = new ResizeObserver(() => {
          if (container.clientWidth && container.clientHeight) this.resetView();
        });
        this.pendingFit.observe(container);
      }

      return;
    }

    this.pendingFit?.disconnect();
    this.pendingFit = undefined;

    const workareaToDimensionRatio = Math.min(containerWidth / width, containerHeight / height);
    const zoomLevel = workareaToDimensionRatio * 0.95;
    const workAreaWidth = width * zoomLevel;
    const workAreaHeight = height * zoomLevel;
    const offsetX = (containerWidth - workAreaWidth) / 2 + viewport.left - bounds.left;
    const offsetY = (containerHeight - workAreaHeight) / 2 + viewport.top - bounds.top;

    if (zoomLevel <= 0) {
      return;
    }

    this.zoom(zoomLevel);

    if (background && workArea) {
      const x = Number.parseFloat(background.getAttribute('x') ?? '0');
      const y = Number.parseFloat(background.getAttribute('y') ?? '0');
      const defaultScroll = {
        x: (x - offsetX) / zoomLevel,
        y: (y - offsetY) / zoomLevel + minY,
      };

      workArea.scrollLeft = defaultScroll.x * zoomLevel;
      workArea.scrollTop = defaultScroll.y * zoomLevel;
    }
  };
}

// singleton
const workareaManager = new WorkareaManager();

export default workareaManager;
