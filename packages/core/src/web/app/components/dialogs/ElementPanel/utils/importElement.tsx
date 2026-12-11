import type { ComponentType } from 'react';
import React from 'react';

import paper from 'paper';
import ReactDomServer from 'react-dom/server';

import progressCaller from '@core/app/actions/progress-caller';
import { builtInElements } from '@core/app/constants/element-panel-constants';
import { withCanvasLocked } from '@core/app/svgedit/canvases/canvasLock';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { importPathAsStl, importSvgElementAsStl } from '@core/app/svgedit/operations/import/importStl/importPath';
import { fixEnd } from '@core/app/svgedit/operations/pathActions';
import type { PlaceNewContentOptions } from '@core/app/svgedit/operations/placeNewContent';
import placeNewContent from '@core/app/svgedit/operations/placeNewContent';
import selectionManager from '@core/app/svgedit/selection';
import workareaManager from '@core/app/svgedit/workarea';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { getNPIconByID } from '@core/helpers/api/flux-id';
import updateElementColor from '@core/helpers/color/updateElementColor';
import { collectPathItems } from '@core/helpers/generator/collectPathItems';
import i18n from '@core/helpers/i18n';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import importIcon from '../Element/importIcon';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

const TARGET_SIZE_SCENE = 500;
const progressId = 'import-noun-project-svg';

/**
 * Moves a new element into view and records the insert and the move as one undo step.
 */
const addPlacedToHistory = (elem: SVGGraphicsElement, placement?: PlaceNewContentOptions): void => {
  const batchCmd = new history.BatchCommand('Insert Element');

  batchCmd.addSubCommand(new history.InsertElementCommand(elem));
  placeNewContent([elem], batchCmd, placement);
  undoManager.addCommandToHistory(batchCmd);
};

/**
 * Parse SVG string with paper.js, unite all paths into one, create element via addSvgElementFromJson.
 * Scale to fit 500x500 scene units (matching builtInElements convention).
 */
const importSvgPaths = async (
  svgString: string,
  isFromNounProject = false,
  placement?: PlaceNewContentOptions,
): Promise<null | SVGElement> => {
  const canvas = document.createElement('canvas');
  const project = new paper.Project(canvas);

  try {
    const svgItem = project.importSVG(svgString, { expandShapes: true });
    const pathItems = collectPathItems(svgItem);

    if (pathItems.length === 0) return null;

    // Unite all paths into a single path
    let unitedPath = pathItems[0];

    for (let i = 1; i < pathItems.length; i += 1) {
      const newPath = unitedPath.unite(pathItems[i]);

      unitedPath.remove();
      pathItems[i].remove();
      unitedPath = newPath;
    }

    // Scale to fit TARGET_SIZE_SCENE x TARGET_SIZE_SCENE
    const { bounds } = unitedPath;
    const scale = Math.min(TARGET_SIZE_SCENE / bounds.width, TARGET_SIZE_SCENE / bounds.height);

    unitedPath.scale(scale, new paper.Point(bounds.x, bounds.y));
    unitedPath.bounds.left = 0;
    unitedPath.bounds.top = 0;

    const d = unitedPath.pathData;

    if (isInnerEngravingActive()) {
      await importPathAsStl(d, { preserveSource: true, unit: 'scene' });

      return null;
    }

    const pathEl = svgCanvas.addSvgElementFromJson({
      attr: {
        d,
        fill: '#000',
        'fill-opacity': '1',
        id: svgCanvas.getNextId(),
        stroke: '#000',
        'stroke-width': 1,
      },
      element: 'path',
    }) as SVGPathElement;

    if (isFromNounProject) pathEl.setAttribute('data-np', '1');

    pathEl.setAttribute('d', svgCanvas.pathActions.convertPath(pathEl, false));
    fixEnd(pathEl);
    updateElementColor(pathEl);
    addPlacedToHistory(pathEl, placement);
    selectionManager.selectOnly([pathEl]);

    return pathEl;
  } finally {
    project.remove();
  }
};

/**
 * Import a builtInElements jsonMap shape directly via addSvgElementFromJson.
 */
const importJsonElement = (
  jsonMap: { attr: Record<string, any>; element: string },
  placement?: PlaceNewContentOptions,
): SVGElement => {
  const newElement = svgCanvas.addSvgElementFromJson({
    ...jsonMap,
    attr: { ...jsonMap.attr, id: svgCanvas.getNextId() },
  });

  updateElementColor(newElement);
  addPlacedToHistory(newElement as SVGGraphicsElement, placement);
  selectionManager.selectOnly([newElement]);

  return newElement;
};

/**
 * Load builtin SVG icon by key (e.g. "basic/icon-arrow1"), parse and import.
 * Uses dynamic import → renderToStaticMarkup → paper.js parse.
 */
const importBuiltinIcon = async (key: string, placement?: PlaceNewContentOptions): Promise<null | SVGElement> => {
  const IconComponent: ComponentType = await importIcon(key);
  const iconString = ReactDomServer.renderToStaticMarkup(<IconComponent />).replace(
    /fill= ?"#(fff(fff)?|FFF(FFF))"/g,
    'fill="none"',
  );

  return importSvgPaths(iconString, false, placement);
};

export interface ImportElementOptions {
  /**
   * Asked once an online icon has arrived, right before it is placed: false drops it. My Assets
   * passes its account check, so an icon requested for one account is never placed for another.
   */
  authorize?: () => boolean;
}

/**
 * Fetch NP icon by ID, decode base64, parse and import.
 * Shows progress indicator during fetch.
 */
const importNPIcon = async (
  id: string,
  placement?: PlaceNewContentOptions,
  { authorize }: ImportElementOptions = {},
): Promise<null | SVGElement> => {
  progressCaller.openNonstopProgress({ id: progressId, message: i18n.lang.beambox.popup.loading_image });

  try {
    const base64 = await getNPIconByID(id);

    if (!base64) return null;

    const res = await fetch(base64);
    const svgString = await res.text();

    if (authorize && !authorize()) return null;

    return await importSvgPaths(svgString, true, placement);
  } finally {
    progressCaller.popById(progressId);
  }
};

/**
 * Unified entry point. Determines type from key format:
 * - "np/{id}" → importNPIcon
 * - key with builtInElements[fileName] → importJsonElement
 * - otherwise → importBuiltinIcon
 */
const importElementToCanvasUnlocked = async (
  key: string,
  placement?: PlaceNewContentOptions,
  options?: ImportElementOptions,
): Promise<null | SVGElement> => {
  if (key.startsWith('np/')) {
    const id = key.substring(3);

    return importNPIcon(id, placement, options);
  }

  // Extract fileName from key (last segment after '/')
  const fileName = key.includes('/') ? key.split('/').pop()! : key;

  if (builtInElements[fileName]) {
    if (isInnerEngravingActive()) {
      const source = builtInElements[fileName];
      const elem = document.createElementNS('http://www.w3.org/2000/svg', source.element);

      Object.entries(source.attr).forEach(([key, value]) => elem.setAttribute(key, String(value)));
      await importSvgElementAsStl(elem, { preserveSource: true, unit: 'scene' });

      return null;
    }

    return importJsonElement(builtInElements[fileName], placement);
  }

  return importBuiltinIcon(key, placement);
};

const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

/**
 * On phones: zoom so the newly inserted element fills about half of the visible canvas (half its
 * width, or half its height for tall artwork) and centre it. Runs once, two frames after the insert
 * so the sheet has closed; skipped when the element is no longer the selection or has no size.
 */
export const frameInsertedElement = async (elem: SVGElement): Promise<void> => {
  await nextFrame();
  await nextFrame();

  const selected = selectionManager.getSelectedElements();

  if (selected.length !== 1 || selected[0] !== elem) return;

  const { height, width } = (elem as SVGGraphicsElement).getBBox();
  const workarea = document.getElementById('workarea');

  if (!workarea || !Number.isFinite(width) || !Number.isFinite(height) || (width <= 0 && height <= 0)) return;

  const ratios: number[] = [];

  if (width > 0) ratios.push((0.5 * workarea.clientWidth) / width);

  if (height > 0) ratios.push((0.5 * workarea.clientHeight) / height);

  workareaManager.zoom(Math.min(...ratios));
  elem.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'center' });
};

// an insert that awaits keeps the canvas it started on: no canvas can be shown until it is done
export const importElementToCanvas = (
  ...args: Parameters<typeof importElementToCanvasUnlocked>
): ReturnType<typeof importElementToCanvasUnlocked> => withCanvasLocked(() => importElementToCanvasUnlocked(...args));
