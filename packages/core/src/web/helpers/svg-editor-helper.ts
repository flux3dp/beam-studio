import type { ISVGEditor } from '@core/app/actions/beambox/svg-editor';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

interface ISVGGlobal {
  Canvas: ISVGCanvas;
  Edit: any;
  Editor: ISVGEditor;
}

export const getSVGCanvas = () => {
  if (!window.svgCanvas) {
    throw new Error('Access to svgCanvas before svgCanvas was inited');
  }

  return window.svgCanvas;
};

export const getSVGEditor = () => window.svgEditor;

export const getSVGEdit = () => window.svgedit;

/** The canvas on the page, if one was built; never throws */
const peekSVGCanvas = (): ISVGCanvas | undefined => window.svgCanvas;

const getSVGGlobal = (): ISVGGlobal => ({
  Canvas: getSVGCanvas(),
  Edit: getSVGEdit(),
  Editor: getSVGEditor(),
});

// every module's callback, so a later editor init (the editor page mounted again) hands them its canvas
const subscribers: Array<(p: ISVGGlobal) => void> = [];
let readyWaiters: Array<(p: ISVGGlobal) => void> = [];
let initializedCanvas: ISVGCanvas | undefined;

export const getSVGAsync = (callback: (p: ISVGGlobal) => void): void => {
  let isDelivered = false;
  const deliver = (globalSVG: ISVGGlobal) => {
    isDelivered = true;
    callback(globalSVG);
  };

  subscribers.push(deliver);

  if (initializedCanvas && initializedCanvas === peekSVGCanvas() && getSVGEditor()) {
    deliver(getSVGGlobal());

    return;
  }

  const refreshTimer = setInterval(() => {
    if (isDelivered) {
      clearInterval(refreshTimer);

      return;
    }

    if (!peekSVGCanvas()) {
      return;
    }

    if (!getSVGEditor()) {
      return;
    }

    deliver(getSVGGlobal());
    clearInterval(refreshTimer);
  }, 200);
};

/** The canvas of the editor on the page has been built (its content is in the document) */
export const isSVGEditorReady = (): boolean =>
  Boolean(
    initializedCanvas &&
      initializedCanvas === peekSVGCanvas() &&
      getSVGEditor() &&
      initializedCanvas.getContentElem()?.isConnected,
  );

/** Dockview moves an initialized editor out of the DOM while reloading a preloaded tab's layout. */
export const notifySVGEditorAttached = (): void => {
  if (!readyWaiters.length || !isSVGEditorReady()) return;

  const globalSVG = getSVGGlobal();
  const waiters = readyWaiters;

  readyWaiters = [];
  waiters.forEach((resolve) => resolve(globalSVG));
};

/**
 * Called by the editor at the end of its init: every module registered through getSVGAsync gets the
 * new canvas now, before anything waiting for the editor runs.
 */
export const notifySVGEditorInited = (): void => {
  const globalSVG = getSVGGlobal();

  initializedCanvas = globalSVG.Canvas;
  subscribers.forEach((deliver) => deliver(globalSVG));
  notifySVGEditorAttached();
};

/**
 * Resolves once the editor on the page has finished its init and every module holds its canvas;
 * immediately when it already has. A canvas left over from an editor page that was unmounted does
 * not count. A dock reload can reattach the same editor without another init.
 */
export const waitForSVGEditor = (): Promise<ISVGGlobal> => {
  if (isSVGEditorReady()) return Promise.resolve(getSVGGlobal());

  return new Promise((resolve) => readyWaiters.push(resolve));
};
