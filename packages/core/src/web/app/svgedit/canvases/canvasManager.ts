/**
 * Canvas actions of a document (docs/prd/multi-canvas.md): switch, add and the other structural
 * edits of the Canvases pane. Layer and canvas state is still written by layerManager alone; this
 * module edits the SVG through history commands and asks layerManager to resync.
 */
import { useResumeConfigStore } from '@core/app/components/dialogs/PrintAndCut/resumeConfigStore';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { layerColorPalette } from '@core/app/constants/layerColorPalette';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import autoAlign from '@core/app/svgedit/autoAlign';
import { remapGroupIds } from '@core/app/svgedit/group/crossLayerGroup';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager, { formatDefaultCanvasName } from '@core/app/svgedit/layer/layerManager';
import { remapOriginalLayers, toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import { releaseUseReferences } from '@core/app/svgedit/operations/releaseUseReferences';
import selectionManager from '@core/app/svgedit/selection';
import { isSymbolEditing } from '@core/app/svgedit/symbolDef/editMode/store';
import textActions from '@core/app/svgedit/text/textactions';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import getCopyName from '@core/helpers/getCopyName';
import i18n from '@core/helpers/i18n';
import { CopiedReferences } from '@core/helpers/layer/copiedReferences';
import { cloneLayer, createLayer } from '@core/helpers/layer/layer-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import { isCanvasSwitchLocked } from './canvasLock';
import type { CanvasRecord } from './constants';
import { CANVAS_ID_ATTR } from './constants';
import { finishCanvasPath } from './finishCanvasPath';
import { setCommandCanvasNavigation } from './historyCanvas';
import {
  createCanvasMetadataElement,
  findCanvasMetadata,
  generateCanvasId,
  getNextCanvasName,
  needsCanvasMetadata,
  serializeCanvasRecords,
} from './registry';

const NON_DRAWABLE_TAGS = new Set(['clipPath', 'defs', 'filter', 'linearGradient', 'mask', 'radialGradient', 'title']);

const getSvgContent = (): null | SVGSVGElement =>
  document.getElementById('svgcontent') as unknown as null | SVGSVGElement;

export { acquireCanvasLock, isCanvasSwitchLocked, withCanvasLocked } from './canvasLock';

/** Whether the editor can show another canvas now */
export const canSwitchCanvas = (): boolean =>
  !isCanvasSwitchLocked() && useCanvasStore.getState().mode === CanvasMode.Draw && !isInnerEngravingActive();

/** Whether canvases can be added to the open document now */
export const canAddCanvas = (): boolean => canSwitchCanvas() && !getAddCanvasBlocker();

/**
 * Leave whatever the editor is in the middle of on the current canvas: a text edit is committed
 * (with its own undo step), node editing ends and nothing stays selected.
 */
export const prepareCanvasChange = ({ replayingHistory = false } = {}): void => {
  if (textActions.isEditing) textActions.toSelectMode();

  finishCanvasPath({ replayingHistory });
  selectionManager.clearSelection();
};

/** Refresh what is derived from the visible layers once another canvas shows */
const afterCanvasChange = (): void => {
  autoAlign.collectAlignPoints();
};

/**
 * Show another canvas. Never dirties the file, never enters the history and keeps zoom, pan,
 * the bed and the clipboard.
 */
export const switchCanvas = (canvasId: string): boolean => {
  if (canvasId === layerManager.getActiveCanvasId()) return true;

  if (!canSwitchCanvas() || !getCanvases().some(({ id }) => id === canvasId)) return false;

  return showCanvas(canvasId);
};

/** Preview may navigate but must never unlock editing commands or a running export. */
export const switchPreviewCanvas = (canvasId: string): boolean => {
  if (useCanvasStore.getState().mode !== CanvasMode.PathPreview || isCanvasSwitchLocked() || isInnerEngravingActive()) {
    return false;
  }

  if (canvasId === layerManager.getActiveCanvasId()) return true;

  if (!getCanvases().some(({ id }) => id === canvasId)) return false;

  return showCanvas(canvasId);
};

const showCanvas = (canvasId: string): boolean => {
  prepareCanvasChange();

  const switched = layerManager.setActiveCanvas(canvasId);

  if (switched) afterCanvasChange();

  return switched;
};

const getCanvases = (): CanvasRecord[] => useCanvasesStore.getState().canvases;

/** Undo clears the active selection before restoring the removed layers and registry. */
const removeCanvasElement = (element: Element, batchCmd: IBatchCommand): void => {
  const { parentNode } = element;
  let { nextSibling } = element;

  while (nextSibling instanceof Element && nextSibling.hasAttribute('data-tempgroup')) {
    nextSibling = nextSibling.nextSibling;
  }

  element.remove();
  batchCmd.addSubCommand(new history.RemoveElementCommand(element, nextSibling, parentNode!));
};

/**
 * Store `records` as the document's registry, as one undoable change inside `batchCmd`. A plain
 * single default canvas has no registry element at all.
 */
export const writeCanvasRecords = (records: CanvasRecord[], batchCmd: IBatchCommand): void => {
  const svgContent = getSvgContent();

  if (!svgContent) return;

  const metadata = findCanvasMetadata(svgContent);
  const shouldStore = needsCanvasMetadata(records, formatDefaultCanvasName(1));

  if (!shouldStore) {
    if (metadata) removeCanvasElement(metadata, batchCmd);

    return;
  }

  if (metadata) {
    const text = serializeCanvasRecords(records);

    if (metadata.textContent === text) return;

    const oldText = metadata.textContent;

    metadata.textContent = text;
    batchCmd.addSubCommand(new history.ChangeElementCommand(metadata, { '#text': oldText }));

    return;
  }

  const element = createCanvasMetadataElement(svgContent.ownerDocument, records);

  svgContent.appendChild(element);
  batchCmd.addSubCommand(new history.InsertElementCommand(element));
};

/** The first free localized "Layer N" on the active canvas (another canvas may have one too) */
const getNewLayerName = (): string => {
  const base = i18n.lang.beambox.right_panel.layer_panel.layers.layer;
  let i = 1;

  while (layerManager.isLayerNameTaken(`${base} ${i}`)) i += 1;

  return `${base} ${i}`;
};

/**
 * Add a canvas after the active one and show it, with one new layer to draw on (document defaults,
 * shown, unlocked). One undo step removes both and shows the previous canvas again.
 */
export const addCanvas = (): null | string => addGeneratedCanvas();

/** Populate a new canvas in the same undo step, before it becomes visible to listeners. */
export const addGeneratedCanvas = (options?: {
  name: string;
  populate: (batch: IBatchCommand) => boolean;
}): null | string => {
  if (!canAddCanvas()) return null;

  const canvases = getCanvases();
  const previousId = layerManager.getActiveCanvasId();
  const id = generateCanvasId(canvases.map((canvas) => canvas.id));
  const taken = new Set(canvases.map((canvas) => canvas.name));
  const name = options
    ? taken.has(options.name)
      ? getCopyName(options.name, (candidate) => taken.has(candidate))
      : options.name
    : getNextCanvasName(
        canvases.map((canvas) => canvas.name),
        formatDefaultCanvasName,
      );
  const records = [...canvases];

  records.splice(records.findIndex((canvas) => canvas.id === previousId) + 1, 0, { id, name });

  const batchCmd = new history.BatchCommand('Add Canvas');

  prepareCanvasChange();
  writeCanvasRecords(records, batchCmd);
  // the new canvas becomes active before its layer is created, so createLayer tags the layer with it
  layerManager.resync(id, { repairEmptyCanvases: false });

  // like a new document's first layer: black 1, so the colour pill shows a colour right away
  if (options) {
    if (!finishGeneratedCanvas(() => options.populate(batchCmd), batchCmd, previousId)) return null;
  } else {
    createLayer(getNewLayerName(), { hexCode: layerColorPalette[0].hex, initConfig: true, parentCmd: batchCmd });
  }

  layerManager.resync(id);
  setCommandCanvasNavigation(batchCmd, previousId, id);
  undoManager.addCommandToHistory(batchCmd);
  afterCanvasChange();

  return id;
};

export type RenameCanvasResult = 'empty' | 'ok' | 'taken' | 'unchanged';

/**
 * Rename a canvas: outer whitespace is trimmed, any other spelling is kept. An empty name or one
 * another canvas of the document has is refused. The canvas ID and layer titles never change.
 */
export const renameCanvas = (canvasId: string, name: string): RenameCanvasResult => {
  const canvases = getCanvases();
  const target = canvases.find(({ id }) => id === canvasId);
  const trimmed = name.trim();

  // Symbol edits have a private undo stack. A document rename recorded
  // on that stack would survive Apply without a corresponding undo.
  if (!target || isSymbolEditing()) return 'unchanged';

  if (!trimmed) return 'empty';

  if (trimmed === target.name) return 'unchanged';

  if (canvases.some(({ id, name: other }) => id !== canvasId && other === trimmed)) return 'taken';

  const batchCmd = new history.BatchCommand('Rename Canvas');

  writeCanvasRecords(
    canvases.map((canvas) => (canvas.id === canvasId ? { ...canvas, name: trimmed } : canvas)),
    batchCmd,
  );

  if (batchCmd.isEmpty()) return 'unchanged';

  setCommandCanvasNavigation(batchCmd, layerManager.getActiveCanvasId(), layerManager.getActiveCanvasId());
  undoManager.addCommandToHistory(batchCmd);
  layerManager.resync();

  return 'ok';
};

/** Set or remove an attribute of an element as one undoable change inside `batchCmd` */
const setTag = (group: Element, value: null | string, batchCmd: IBatchCommand): void => {
  const previous = group.getAttribute(CANVAS_ID_ATTR);

  if (previous === value) return;

  if (value === null) group.removeAttribute(CANVAS_ID_ATTR);
  else group.setAttribute(CANVAS_ID_ATTR, value);

  batchCmd.addSubCommand(new history.ChangeElementCommand(group, { [CANVAS_ID_ATTR]: previous }));
};

/**
 * Re-encode membership for a new first row (Data contracts, "Changing the first row"): the groups
 * of the old first canvas get its ID, the new first canvas's groups lose theirs. Owners are read
 * against the old order before anything changes; nothing moves in the DOM.
 */
const rebaseFirstCanvas = (oldFirstId: string, newFirstId: string, batchCmd: IBatchCommand): void => {
  if (oldFirstId === newFirstId) return;

  const groups = layerManager
    .getDocumentLayers()
    .map((layer) => layer.getGroup())
    .filter((group) => group.parentNode);
  const owners = groups.map((group) => group.getAttribute(CANVAS_ID_ATTR) || oldFirstId);

  groups.forEach((group, i) => {
    if (owners[i] === oldFirstId) setTag(group, oldFirstId, batchCmd);
    else if (owners[i] === newFirstId) setTag(group, null, batchCmd);
  });
};

/**
 * Move a canvas to another place in the list. The artwork never moves; when the first row changes,
 * so does the file cover and the implicit owner of untagged layers. One undo step.
 */
export const moveCanvas = (canvasId: string, toIndex: number): boolean => {
  if (!canSwitchCanvas()) return false;

  const canvases = getCanvases();
  const from = canvases.findIndex(({ id }) => id === canvasId);
  const to = Math.max(0, Math.min(toIndex, canvases.length - 1));

  if (from < 0 || from === to) return false;

  const records = [...canvases];
  const [moved] = records.splice(from, 1);

  records.splice(to, 0, moved);

  const activeId = layerManager.getActiveCanvasId();
  const batchCmd = new history.BatchCommand('Move Canvas');

  rebaseFirstCanvas(canvases[0].id, records[0].id, batchCmd);
  writeCanvasRecords(records, batchCmd);
  setCommandCanvasNavigation(batchCmd, activeId, activeId);
  undoManager.addCommandToHistory(batchCmd);
  layerManager.resync();

  return true;
};

/** Whether any layer of the canvas holds something drawn, hidden and locked layers included */
export const hasCanvasContent = (canvasId: string): boolean => {
  // Multi-selection temporarily reparents the artwork outside every layer.
  if (
    canvasId === layerManager.getActiveCanvasId() &&
    document.querySelector('#svgcontent > g[data-tempgroup] > :not([data-imageborder])')
  ) {
    return true;
  }

  return layerManager
    .getCanvasLayers(canvasId)
    .some((layer) => Array.from(layer.getGroup().children).some((child) => !NON_DRAWABLE_TAGS.has(child.tagName)));
};

/**
 * Delete a canvas with all its layers, in one undo step that brings back its name, place, layers
 * and eyes. The last canvas cannot be deleted. If it was the one being edited, the next row (or the
 * previous one at the end of the list) is shown.
 */
export const deleteCanvas = (canvasId: string): boolean => {
  if (!canSwitchCanvas()) return false;

  const canvases = getCanvases();
  const index = canvases.findIndex(({ id }) => id === canvasId);

  if (index < 0 || canvases.length <= 1) return false;

  const activeId = layerManager.getActiveCanvasId();
  const records = canvases.filter(({ id }) => id !== canvasId);
  const nextActiveId = activeId === canvasId ? (records[index] ?? records[index - 1]).id : activeId;
  const batchCmd = new history.BatchCommand('Delete Canvas');

  if (activeId === canvasId) prepareCanvasChange();

  const groups = layerManager.getCanvasLayers(canvasId).map((layer) => layer.getGroup());

  groups.forEach((group) => removeCanvasElement(group, batchCmd));
  releaseUseReferences(groups, batchCmd);
  // deleting the first row makes the next one the owner of untagged layers
  rebaseFirstCanvas(canvases[0].id, records[0].id, batchCmd);
  writeCanvasRecords(records, batchCmd);
  setCommandCanvasNavigation(batchCmd, activeId, nextActiveId);
  undoManager.addCommandToHistory(batchCmd);
  layerManager.resync(nextActiveId);
  afterCanvasChange();

  return true;
};

function finishGeneratedCanvas(populate: () => boolean, batch: IBatchCommand, previousId: string) {
  try {
    if (populate()) return true;
  } catch (error) {
    console.warn('Could not populate canvas', error);
  }

  batch.unapply(undefined);
  layerManager.resync(previousId);
  afterCanvasChange();

  return false;
}

/** Layer attributes the eye, lock and look of a duplicate copy along with its parameters */
const COPIED_LAYER_ATTRIBUTES = [
  'display',
  'data-lock',
  'data-fullcolor',
  'opacity',
  'transform',
  'transform-origin',
  'transform-box',
];

/**
 * Duplicate a canvas after itself and show the copy: every layer (empty, hidden and locked ones too)
 * with its order, parameters, colour, eye, lock, artwork and display name, under new logical layer
 * names (the copy's canvas ID) and element IDs. One undo step removes the copy.
 */
export const duplicateCanvas = (canvasId: string): null | string => duplicateWithEdits(canvasId);

/** Only edit newly inserted layers. Their insertion commands retain the final subtrees on redo. */
export const duplicateWithEdits = (
  canvasId: string,
  edit?: (sources: SVGGElement[], copies: SVGGElement[]) => boolean,
): null | string => {
  if (!canAddCanvas()) return null;

  const canvases = getCanvases();
  const index = canvases.findIndex(({ id }) => id === canvasId);

  if (index < 0) return null;

  const previousId = layerManager.getActiveCanvasId();
  const sources = layerManager.getCanvasLayers(canvasId).map((layer) => layer.getGroup());
  const id = generateCanvasId(canvases.map((canvas) => canvas.id));
  const takenNames = new Set(canvases.map((canvas) => canvas.name));
  // named as Duplicate Layer names its copy: "Canvas 1 copy", "Canvas 1 copy 2"…
  const name = getCopyName(canvases[index].name, (candidate) => takenNames.has(candidate));
  const records = [...canvases];

  records.splice(index + 1, 0, { id, name });

  const batchCmd = new history.BatchCommand('Duplicate Canvas');

  prepareCanvasChange();
  writeCanvasRecords(records, batchCmd);
  // the copy becomes active first, so each cloned layer is created on it
  layerManager.resync(id, { repairEmptyCanvases: false });

  const copies: SVGGElement[] = [];
  const copyKeys = new Map<string, string>();
  const copiedReferences = new CopiedReferences();

  sources.forEach((source) => {
    const title = source.querySelector(':scope > title')?.textContent ?? '';
    // the same name the source shows: names are unique per canvas
    const res = cloneLayer(title, {
      copiedReferences,
      isSub: true,
      name: toDisplayLayerName(title),
      parentCmd: batchCmd,
      source,
    });

    if (!res) return;

    copies.push(res.elem);
    copyKeys.set(title, res.name);

    COPIED_LAYER_ATTRIBUTES.forEach((attribute) => {
      const value = source.getAttribute(attribute);

      if (value !== null) res.elem.setAttribute(attribute, value);
    });
  });
  copiedReferences.resolve();
  // copied groups remember the source canvas's layers: point them at the copies (new elements, so the
  // insertions' undo takes this along)
  copies.forEach((copy) => remapOriginalLayers(copy, (oldKey) => copyKeys.get(oldKey)));
  // In one call for all the layers, as Duplicate Layer does: the copies of a cross-layer group form a
  // group of their own, apart from the source canvas's
  remapGroupIds(copies.flatMap((copy) => Array.from(copy.children)));

  if (
    edit &&
    !finishGeneratedCanvas(() => copies.length === sources.length && edit(sources, copies), batchCmd, previousId)
  ) {
    return null;
  }

  layerManager.resync(id);
  setCommandCanvasNavigation(batchCmd, previousId, id);
  undoManager.addCommandToHistory(batchCmd);
  afterCanvasChange();

  return id;
};

/** The canvas records as they are now, for the pane */
export const getCanvasRecords = getCanvases;

/** Why a canvas cannot be added now, or null when it can */
export const getAddCanvasBlocker = (): 'inner-engraving' | 'print-and-cut' | null => {
  if (isInnerEngravingActive()) return 'inner-engraving';

  // one saved Print and Cut alignment belongs to a single-canvas document (decision 3)
  if (useResumeConfigStore.getState().config) return 'print-and-cut';

  return null;
};

export default {
  addCanvas,
  canAddCanvas,
  canSwitchCanvas,
  deleteCanvas,
  duplicateCanvas,
  getAddCanvasBlocker,
  hasCanvasContent,
  moveCanvas,
  prepareCanvasChange,
  renameCanvas,
  switchCanvas,
};
