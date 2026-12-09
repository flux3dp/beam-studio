import { sprintf } from 'sprintf-js';

import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import progressCaller from '@core/app/actions/progress-caller';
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
import updateElementColor from '@core/helpers/color/updateElementColor';
import updateLayerColor from '@core/helpers/color/updateLayerColor';
import i18n from '@core/helpers/i18n';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { SymbolAttr } from '../constants';
import { getViewCenter } from '../fileSymbols';
import { getDefLayerGroups, getInstanceGroups, getSymbolDef, getSymbolName } from '../getters';
import { copyDefLayerContent, fillInstanceGroup } from '../instance';

import { useSymbolEditStore } from './store';

const { svgedit } = window;

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

/** Instances above this count are rebuilt with a progress bar (docs/prd/symbol.md §7) */
const PROGRESS_THRESHOLD = 20;
const PROGRESS_ID = 'symbol-apply';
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

const getLayerContent = (layer: Element): Element[] =>
  Array.from(layer.children).filter((child) => child.tagName !== 'title');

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

const putCanvasBack = (current: Session): void => {
  current.stashed.forEach(({ fragment, layer }) => layer.appendChild(fragment));
};

const finish = (current: Session): void => {
  removeBasePoint();
  undoManager.restore(current.undoStash);
  session = null;
  useSymbolEditStore.setState({ info: null });
  layerManager.resync();

  if (layerManager.hasLayer(current.currentLayerName)) layerManager.setCurrentLayer(current.currentLayerName);

  svgCanvas?.call('changed', []);
};

export const getSymbolEditSession = (): null | Readonly<Session> => session;

/**
 * Enters the edit mode of a definition (docs/prd/symbol.md §5.6): the canvas content is set aside,
 * the definition content is laid out at the base point, and the history starts empty.
 *
 * @param instance the instance it is entered from; its base point is used. Without it, the center
 * of the view is.
 */
export const enterSymbolEditMode = (defId: string, instance?: SVGGElement): boolean => {
  if (session) return false;

  const def = getSymbolDef(defId);

  if (!def) return false;

  selectionManager.ungroupAllTempGroup();
  selectionManager.clearSelection();

  const basePoint = instance ? getInstanceBasePoint(instance) : getViewCenter();
  const layers = getLayerElements();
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

  getDefLayerGroups(def).forEach((defLayerGroup) => {
    const layerName = defLayerGroup.getAttribute(SymbolAttr.defLayer)!;
    // the layer may be gone (deleted after the symbol was made): it is made again for the edit, and
    // kept on apply like any layer added while editing
    const layer =
      layerManager.getLayerElementByName(layerName) ??
      layerManager.createLayer(layerName, { addToHistory: false })?.getGroup();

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
    copies.forEach((copy) => updateElementColor(copy));
  });

  session = { basePoint, currentLayerName, defId, hadUnsavedChanges, layerSnapshots, stashed, undoStash };
  drawBasePoint(basePoint);
  useSymbolEditStore.setState({ info: { defId, name: getSymbolName(def) } });
  layerManager.resync();

  const firstLayerName = getDefLayerGroups(def)[0]?.getAttribute(SymbolAttr.defLayer);

  if (firstLayerName && layerManager.hasLayer(firstLayerName)) layerManager.setCurrentLayer(firstLayerName);

  svgCanvas?.call('changed', []);

  return true;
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

/** Leaves the edit mode without changing the definition (docs/prd/symbol.md §5.6, cancel) */
export const cancelSymbolEdit = (): void => {
  const current = session;

  if (!current) return;

  selectionManager.ungroupAllTempGroup();
  selectionManager.clearSelection();

  // eslint-disable-next-line no-empty
  while (undoManager.undo()) {}

  const known = new Set(current.layerSnapshots.map(({ elem }) => elem));

  // anything the history missed: layer attributes and layers added without a command
  getLayerElements()
    .filter((layer) => !known.has(layer))
    .forEach((layer) => layer.remove());
  current.layerSnapshots.forEach(({ attrs, elem }) => {
    const changed = diffAttributes(elem, attrs);

    if (changed) {
      setAttributes(elem, attrs);
      updateLayerColor(elem);
    }

    getLayerContent(elem).forEach((child) => child.remove());
  });

  putCanvasBack(current);
  currentFileManager.setHasUnsavedChanges(current.hadUnsavedChanges);
  finish(current);
};

const rebuildInstances = async (
  defId: string,
  defLayerGroup: SVGGElement,
  layerChanged: boolean,
  batchCmd: IBatchCommand,
): Promise<number> => {
  const layerName = defLayerGroup.getAttribute(SymbolAttr.defLayer)!;
  const targetLayer = layerManager.getLayerElementByName(layerName);
  const groups = getInstanceGroups(defId);
  const showProgress = groups.length > PROGRESS_THRESHOLD;
  const t = i18n.lang.symbol;

  if (showProgress) {
    await progressCaller.openSteppingProgress({ id: PROGRESS_ID, message: t.applying });
  }

  for (let i = 0; i < groups.length; i += 1) {
    const group = groups[i];
    // the group itself is replaced, which keeps the commands to one insert and one remove per
    // instance however much content it has
    const replacement = group.cloneNode(false) as SVGGElement;
    const { nextSibling, parentNode } = group;

    fillInstanceGroup(replacement, defLayerGroup);

    if (layerChanged && targetLayer) targetLayer.appendChild(replacement);
    else parentNode!.insertBefore(replacement, group);

    group.remove();
    batchCmd.addSubCommand(new history.RemoveElementCommand(group, nextSibling!, parentNode!));
    batchCmd.addSubCommand(new history.InsertElementCommand(replacement));
    updateElementColor(replacement);

    if (showProgress && i % 10 === 0) {
      progressCaller.update(PROGRESS_ID, { percentage: Math.round((100 * i) / groups.length) });
      // let the bar paint
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  if (showProgress) progressCaller.popById(PROGRESS_ID);

  return new Set(groups.map((group) => group.getAttribute(SymbolAttr.instance))).size;
};

/**
 * Writes the edited content back to the definition and rebuilds every instance, as one step of the
 * main history (docs/prd/symbol.md §5.6, apply).
 *
 * @returns false when there is nothing that can be applied; the edit mode stays on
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

  // V1 instances live on one layer (docs/prd/symbol.md §8, V2: instances across layers)
  if (filled.length > 1) {
    MessageCaller.openMessage({ content: t.apply_multi_layer, duration: 3, level: MessageLevel.INFO });

    return false;
  }

  const [contentLayer] = filled;
  const layerName = contentLayer.querySelector(':scope > title')?.textContent ?? '';
  const content = getLayerContent(contentLayer);
  const known = new Set(current.layerSnapshots.map(({ elem }) => elem));
  const addedLayers = layers.filter((layer) => !known.has(layer));
  const changedLayers = current.layerSnapshots
    .map(({ attrs, elem }) => ({ changes: diffAttributes(elem, attrs), elem }))
    .filter((item): item is { changes: Record<string, null | string>; elem: SVGGElement } => Boolean(item.changes));

  moveElements(
    content.map(() => -current.basePoint.x),
    content.map(() => -current.basePoint.y),
    content,
    false,
    true,
  );

  const newDefLayerGroup = document.createElementNS(NS.SVG, 'g') as SVGGElement;

  newDefLayerGroup.setAttribute(SymbolAttr.defLayer, layerName);
  content.forEach((elem) => newDefLayerGroup.appendChild(elem));
  layers.forEach((layer) => getLayerContent(layer).forEach((child) => child.remove()));
  putCanvasBack(current);
  finish(current);

  const batchCmd = new history.BatchCommand('Edit Symbol');

  changedLayers.forEach(({ changes, elem }) => {
    batchCmd.addSubCommand(new history.ChangeElementCommand(elem, changes));
  });
  addedLayers.forEach((layer) => batchCmd.addSubCommand(new history.InsertElementCommand(layer)));

  const oldDefLayerGroups = getDefLayerGroups(def);
  const layerChanged = oldDefLayerGroups[0]?.getAttribute(SymbolAttr.defLayer) !== layerName;

  oldDefLayerGroups.forEach((group) => {
    const { nextSibling, parentNode } = group;

    group.remove();
    batchCmd.addSubCommand(new history.RemoveElementCommand(group, nextSibling!, parentNode!));
  });
  def.appendChild(newDefLayerGroup);
  batchCmd.addSubCommand(new history.InsertElementCommand(newDefLayerGroup));

  const count = await rebuildInstances(current.defId, newDefLayerGroup, layerChanged, batchCmd);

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

  return true;
};
