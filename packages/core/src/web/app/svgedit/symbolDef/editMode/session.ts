import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import NS from '@core/app/constants/namespaces';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import history from '@core/app/svgedit/history/history';
import type { UndoStash } from '@core/app/svgedit/history/undoManager';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { moveElements } from '@core/app/svgedit/operations/move';
import selectionManager from '@core/app/svgedit/selection';
import { getTransformList } from '@core/app/svgedit/transform/transformlist';
import workareaManager from '@core/app/svgedit/workarea';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { pauseCapture } from '@core/helpers/browserCopies/signals';
import updateLayerColor from '@core/helpers/color/updateLayerColor';
import i18n from '@core/helpers/i18n';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { ensureSymbolLayer, symbolLayerKey } from '../canvasLayers';
import { instanceSelector, SymbolAttr } from '../constants';
import { getViewCenter } from '../fileSymbols';
import { getDefLayerGroups, getSymbolDef, getSymbolName } from '../getters';
import { copyDefLayerContent } from '../instance';
import { redefineSymbol } from '../redefine';
import updateCopyColor from '../updateCopyColor';

import { useSymbolEditStore } from './store';

const { svgedit } = window;

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

const BASE_POINT_ID = 'symbol_base_point';

interface LayerSnapshot {
  attrs: Record<string, string>;
  elem: SVGGElement;
  name: string;
}

interface Session {
  basePoint: { x: number; y: number };
  currentLayerName: string;
  defId: string;
  hadUnsavedChanges: boolean;
  layerSnapshots: LayerSnapshot[];
  /**
   * called once the edit mode is left, after the apply is in the history. Returning false after an
   * apply makes `applySymbolEdit` return false too: the caller must not go on leaving the page
   */
  onEnd?: (applied: boolean) => boolean | Promise<boolean | void> | void;
  resumeCapture: () => void;
  sourceNames: Map<string, string>;
  /** the canvas content set aside, one fragment per layer */
  stashed: Array<{ fragment: DocumentFragment; layer: SVGGElement }>;
  undoStash: UndoStash;
}

let session: null | Session = null;

const getLayerElements = (): SVGGElement[] =>
  layerManager
    .getAllLayers()
    .map((layer) => layer.getGroup())
    .filter(Boolean) as SVGGElement[];

/** what the user drew on a layer: not its title, nor the color filter (updateLayerColorFilter) */
const getLayerContent = (layer: Element): Element[] =>
  Array.from(layer.children).filter((child) => child.tagName !== 'title' && child.tagName !== 'filter');

const readAttributes = (elem: Element): Record<string, string> =>
  Object.fromEntries(Array.from(elem.attributes).map(({ name, value }) => [name, value]));

const setAttributes = (elem: Element, attrs: Record<string, string>): void => {
  Array.from(elem.attributes)
    .filter(({ name }) => !(name in attrs))
    .forEach(({ name }) => elem.removeAttribute(name));
  Object.entries(attrs).forEach(([name, value]) => elem.setAttribute(name, value));
};

/** Attributes of `elem` that differ from `old`, with their old values (null when added) */
const diffAttributes = (elem: Element, old: Record<string, string>): null | Record<string, null | string> => {
  const now = readAttributes(elem);
  const changes: Record<string, null | string> = {};

  new Set([...Object.keys(now), ...Object.keys(old)]).forEach((name) => {
    if (now[name] !== old[name]) changes[name] = old[name] ?? null;
  });

  return Object.keys(changes).length ? changes : null;
};

const drawBasePoint = ({ x, y }: { x: number; y: number }): void => {
  const background = document.getElementById('canvasBackground');

  if (!background) return;

  const container = document.createElementNS(NS.SVG, 'svg');

  container.id = BASE_POINT_ID;
  container.setAttribute('width', '100%');
  container.setAttribute('height', '100%');
  container.setAttribute('style', 'pointer-events: none; overflow: visible;');
  // in document units, like the other overlays of #canvasBackground (guideLines.ts)
  container.setAttribute('viewBox', `0 0 ${workareaManager.width} ${workareaManager.height}`);

  const arm = 60;

  [
    [x - arm, y, x + arm, y],
    [x, y - arm, x, y + arm],
  ].forEach(([x1, y1, x2, y2]) => {
    const line = document.createElementNS(NS.SVG, 'line');

    Object.entries({ stroke: '#ff7a00', 'stroke-width': '1.5', 'vector-effect': 'non-scaling-stroke', x1, x2, y1, y2 })

      .forEach(([name, value]) => line.setAttribute(name, String(value)));
    container.appendChild(line);
  });
  background.appendChild(container);
};

const removeBasePoint = (): void => document.getElementById(BASE_POINT_ID)?.remove();

/** The canvas point the base point of `instance` is at */
const getInstanceBasePoint = (instance: SVGGElement): { x: number; y: number } => {
  const tlist = getTransformList(instance);

  if (!tlist || tlist.numberOfItems === 0) return { x: 0, y: 0 };

  const { e, f } = svgedit.math.transformListToTransform(tlist).matrix;

  return { x: e, y: f };
};

/** Runs one step of leaving the edit mode; a failing step must not keep the next ones from running */
const safely = (step: () => void): void => {
  try {
    step();
  } catch (error) {
    console.error('Symbol edit mode: a step of leaving failed', error);
  }
};

/**
 * Puts the canvas content back on its layers. A layer the edit took out of the document goes back
 * first, where it was among the layers still there: layer operations that delete a layer are blocked
 * while editing, but the main history knows the layer and its content must never be lost to one
 * that is not (an import dropping the default layer it sees empty, a split of a full color layer).
 */
const putCanvasBack = (current: Session): void => {
  const layers = current.stashed.map(({ layer }) => layer);

  current.stashed.forEach(({ fragment, layer }, index) =>
    safely(() => {
      if (!layer.isConnected) {
        const previous = layers
          .slice(0, index)
          .reverse()
          .find((other) => other.isConnected);
        const next = layers.slice(index + 1).find((other) => other.isConnected);
        const parent = (previous ?? next)?.parentNode ?? document.getElementById('svgcontent');

        // what the edit left on it is not canvas content
        getLayerContent(layer).forEach((child) => child.remove());
        parent?.insertBefore(layer, previous ? previous.nextSibling : (next ?? null));
      }

      layer.appendChild(fragment);
    }),
  );
};

const finish = (current: Session): void => {
  // the session and the store first: whatever fails after, the app is out of the edit mode
  session = null;
  useSymbolEditStore.setState({ info: null });
  safely(current.resumeCapture);
  safely(removeBasePoint);
  safely(() => undoManager.restore(current.undoStash));
  safely(() => layerManager.resync());
  safely(() => {
    if (layerManager.hasLayer(current.currentLayerName)) layerManager.setCurrentLayer(current.currentLayerName);
  });
  safely(() => svgCanvas?.call('changed', []));
};

const showApplyFailure = (error: unknown): void => {
  console.error('Failed to apply the symbol edit', error);
  alertCaller.popUpError({
    message: sprintf(i18n.lang.symbol.apply_failed, error instanceof Error ? error.message : String(error)),
  });
};

export const getSymbolEditSession = (): null | Readonly<Session> => session;

/**
 * Enters the edit mode of a definition (docs/prd/symbol.md §5.6): the canvas content is set aside,
 * the definition content is laid out at the base point, and the history starts empty.
 *
 * @param instance the instance it is entered from; its base point is used. Without it, the center
 * of the view is.
 */
export const enterSymbolEditMode = (
  defId: string,
  instance?: SVGGElement,
  { library = false, onEnd }: { library?: boolean; onEnd?: Session['onEnd'] } = {},
): boolean => {
  // the 3D canvas keeps its objects in the stl store too, which cannot be set aside (§4.1 S1)
  if (session || isInnerEngravingActive()) return false;

  const def = getSymbolDef(defId);

  if (!def) return false;

  selectionManager.ungroupAllTempGroup();
  selectionManager.clearSelection();

  const basePoint = instance ? getInstanceBasePoint(instance) : getViewCenter();
  const layers = getLayerElements();
  // Reuse each local layer for editing and restore the definition key when applying.
  const sourceNames = new Map<string, string>();
  const localNames = new Map<string, string>();

  for (const layer of layers) {
    const local = layer.querySelector(':scope > title')?.textContent;
    const part = Array.from(layer.querySelectorAll(instanceSelector)).find(
      (group) => group.getAttribute(SymbolAttr.ref) === defId && group.hasAttribute(SymbolAttr.slot),
    );
    const source = part?.getAttribute(SymbolAttr.slot);

    if (source && local) localNames.set(source, local);
  }
  for (const group of getDefLayerGroups(def)) {
    const source = group.getAttribute(SymbolAttr.defLayer)!;
    const local = localNames.get(source) ?? symbolLayerKey(source);

    sourceNames.set(local, source);
  }

  const stashed = layers.map((layer) => {
    const fragment = document.createDocumentFragment();

    getLayerContent(layer).forEach((child) => fragment.appendChild(child));

    return { fragment, layer };
  });
  const layerSnapshots = layers.map((elem) => ({
    attrs: readAttributes(elem),
    elem,
    name: elem.querySelector(':scope > title')?.textContent ?? '',
  }));
  const currentLayerName = layerManager.getCurrentLayerName();
  const hadUnsavedChanges = currentFileManager.getHasUnsavedChanges();
  const undoStash = undoManager.stash();
  const current: Session = {
    basePoint,
    currentLayerName,
    defId,
    hadUnsavedChanges,
    layerSnapshots,
    onEnd,
    resumeCapture: pauseCapture(),
    sourceNames,
    stashed,
    undoStash,
  };

  // from here the canvas and the history are set aside: the session is what gives them back, so it
  // exists before anything that can fail
  session = current;

  try {
    layOutDefinition(def, basePoint, localNames);
  } catch (error) {
    // as a cancel: the stashed canvas and history go back, the layers made for the edit are removed
    leaveWithoutApplying(current, false);
    console.error('Failed to enter the symbol edit mode', error);
    alertCaller.popUpError({
      message: sprintf(i18n.lang.symbol.enter_failed, error instanceof Error ? error.message : String(error)),
    });

    return false;
  }

  drawBasePoint(basePoint);
  useSymbolEditStore.setState({ info: { defId, library, name: getSymbolName(def) } });
  layerManager.resync();

  const firstLayerName = getDefLayerGroups(def)[0]?.getAttribute(SymbolAttr.defLayer);

  if (firstLayerName) layerManager.setCurrentLayer(localNames.get(firstLayerName) ?? symbolLayerKey(firstLayerName));

  svgCanvas?.call('changed', []);

  return true;
};

/** Lays copies of the definition content out on the canvas layers, at the base point */
const layOutDefinition = (
  def: SVGSymbolElement,
  basePoint: { x: number; y: number },
  localNames: Map<string, string>,
): void => {
  getDefLayerGroups(def).forEach((defLayerGroup) => {
    const layerName = defLayerGroup.getAttribute(SymbolAttr.defLayer)!;
    // the layer may be gone (deleted after the symbol was made): it is made again for the edit, and
    // kept on apply like any layer added while editing
    const layer = ensureSymbolLayer(localNames.get(layerName) ?? layerName);

    if (!layer) return;

    const copies = copyDefLayerContent(defLayerGroup);

    copies.forEach((copy) => layer.appendChild(copy));
    moveElements(
      copies.map(() => basePoint.x),
      copies.map(() => basePoint.y),
      copies,
      false,
      true,
    );
    copies.forEach((copy) => updateCopyColor(copy));
  });
};

/** Whether anything was done since the edit mode was entered */
export const isSymbolEditDirty = (): boolean => {
  if (!session) return false;

  if (undoManager.getUndoStackSize() > 0) return true;

  const known = new Set(session.layerSnapshots.map(({ elem }) => elem));

  return (
    getLayerElements().some((layer) => !known.has(layer)) ||
    session.layerSnapshots.some(({ attrs, elem }) => diffAttributes(elem, attrs))
  );
};

/**
 * Leaves the edit mode without changing the definition (docs/prd/symbol.md §5.6, cancel). Every
 * step is guarded: the stashed canvas always goes back and the edit mode always ends.
 */
export const cancelSymbolEdit = (): void => {
  if (session) leaveWithoutApplying(session, true);
};

/** @param runEndHook false after a failed apply: a library edit tab stays open to show the error */
const leaveWithoutApplying = (current: Session, runEndHook: boolean): void => {
  safely(() => {
    selectionManager.ungroupAllTempGroup();
    selectionManager.clearSelection();
  });
  safely(() => {
    // eslint-disable-next-line no-empty
    while (undoManager.undo()) {}
  });

  const known = new Set(current.layerSnapshots.map(({ elem }) => elem));

  // anything the history missed: layer attributes and layers added without a command
  safely(() =>
    getLayerElements()
      .filter((layer) => !known.has(layer))
      .forEach((layer) => layer.remove()),
  );
  current.layerSnapshots.forEach(({ attrs, elem }) =>
    safely(() => {
      const changed = diffAttributes(elem, attrs);

      if (changed) {
        setAttributes(elem, attrs);
        updateLayerColor(elem);
      }

      getLayerContent(elem).forEach((child) => child.remove());
    }),
  );

  putCanvasBack(current);
  safely(() => currentFileManager.setHasUnsavedChanges(current.hadUnsavedChanges));
  finish(current);

  if (runEndHook) void current.onEnd?.(false);
};

/** The content of each layer, moved to definition coordinates, as definition layer groups */
const buildDefLayerGroups = (filled: SVGGElement[], basePoint: { x: number; y: number }): SVGGElement[] =>
  filled.map((layer) => {
    const content = getLayerContent(layer);
    const group = document.createElementNS(NS.SVG, 'g') as SVGGElement;

    moveElements(
      content.map(() => -basePoint.x),
      content.map(() => -basePoint.y),
      content,
      false,
      true,
    );
    group.setAttribute(SymbolAttr.defLayer, layer.querySelector(':scope > title')?.textContent ?? '');
    content.forEach((elem) => group.appendChild(elem));

    return group;
  });

/**
 * Writes the edited content back to the definition and rebuilds every instance, as one step of the
 * main history (docs/prd/symbol.md §5.6, apply).
 *
 * @returns false when there is nothing that can be applied (the edit mode stays on), the apply
 * failed (the canvas is back as it was, the definition unchanged, and the user is told), or the
 * end hook could not finish (the symbol is applied here, but not written to the library)
 */
export const applySymbolEdit = async (): Promise<boolean> => {
  const current = session;

  if (!current) return false;

  const def = getSymbolDef(current.defId);

  if (!def) {
    cancelSymbolEdit();

    return false;
  }

  selectionManager.ungroupAllTempGroup();
  selectionManager.clearSelection();

  const t = i18n.lang.symbol;
  const layers = getLayerElements();
  const filled = layers.filter((layer) => getLayerContent(layer).length > 0);

  if (filled.length === 0) {
    MessageCaller.openMessage({ content: t.apply_empty, duration: 3, level: MessageLevel.INFO });

    return false;
  }

  // every layer with content becomes a layer group of the definition, in the stacking order
  const known = new Set(current.layerSnapshots.map(({ elem }) => elem));
  const addedLayers = layers.filter((layer) => !known.has(layer));
  const changedLayers = current.layerSnapshots
    .map(({ attrs, elem }) => ({ changes: diffAttributes(elem, attrs), elem }))
    .filter((item): item is { changes: Record<string, null | string>; elem: SVGGElement } => Boolean(item.changes));
  let newDefLayerGroups: SVGGElement[];

  try {
    newDefLayerGroups = buildDefLayerGroups(filled, current.basePoint);
    newDefLayerGroups.forEach((group) => {
      const source = current.sourceNames.get(group.getAttribute(SymbolAttr.defLayer)!);

      if (source) group.setAttribute(SymbolAttr.defLayer, source);
    });
  } catch (error) {
    // the content may be half moved: nothing of it can be trusted, so leave as a cancel does
    leaveWithoutApplying(current, false);
    showApplyFailure(error);

    return false;
  }

  safely(() => layers.forEach((layer) => getLayerContent(layer).forEach((child) => child.remove())));
  putCanvasBack(current);
  finish(current);

  const batchCmd = new history.BatchCommand('Edit Symbol');
  let count: number;

  try {
    changedLayers.forEach(({ changes, elem }) => {
      batchCmd.addSubCommand(new history.ChangeElementCommand(elem, changes));
    });
    addedLayers.forEach((layer) => batchCmd.addSubCommand(new history.InsertElementCommand(layer)));
    count = await redefineSymbol(def, newDefLayerGroups, batchCmd);
  } catch (error) {
    // the canvas is back; undo what was done of the rewrite, with the layer changes of the edit
    safely(() => batchCmd.unapply());
    safely(() => layerManager.resync());
    safely(() => svgCanvas?.call('changed', []));
    showApplyFailure(error);

    return false;
  }

  const recolor = () => changedLayers.forEach(({ elem }) => updateLayerColor(elem));

  recolor();
  batchCmd.onAfter = () => {
    layerManager.resync();
    recolor();
  };
  undoManager.addCommandToHistory(batchCmd);
  layerManager.resync();
  svgCanvas?.call('changed', []);
  MessageCaller.openMessage({
    content: sprintf(t.applied, count, getSymbolName(def)),
    duration: 3,
    level: MessageLevel.SUCCESS,
  });

  try {
    // false from the hook: what it had to do with the applied symbol is not done (a library write
    // that failed), so whatever is waiting to leave the page must not
    return (await current.onEnd?.(true)) !== false;
  } catch (error) {
    console.error('Symbol edit mode: the end hook failed', error);

    return false;
  }
};
