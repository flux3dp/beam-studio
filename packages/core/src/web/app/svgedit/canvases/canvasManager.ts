/**
 * Canvas actions of a document (docs/prd/multi-canvas.md): switch, add and the other structural
 * edits of the Canvases pane. Layer and canvas state is still written by layerManager alone; this
 * module edits the SVG through history commands and asks layerManager to resync.
 */
import { clickSelect } from '@core/app/actions/canvas/clickSelect';
import { useResumeConfigStore } from '@core/app/components/dialogs/PrintAndCut/resumeConfigStore';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { getMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import autoAlign from '@core/app/svgedit/autoAlign';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager, { formatDefaultCanvasName } from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import textActions from '@core/app/svgedit/text/textactions';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import i18n from '@core/helpers/i18n';
import { createLayer } from '@core/helpers/layer/layer-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import type { CanvasRecord } from './constants';
import { setCommandCanvasNavigation } from './historyCanvas';
import {
  createCanvasMetadataElement,
  findCanvasMetadata,
  generateCanvasId,
  getNextCanvasName,
  needsCanvasMetadata,
  serializeCanvasRecords,
} from './registry';

const getSvgContent = (): null | SVGSVGElement =>
  document.getElementById('svgcontent') as unknown as null | SVGSVGElement;

/** Outputs being prepared (Go, Frame, Path Preview…) keep the canvas they started on */
let outputLocks = 0;

export const isCanvasSwitchLocked = (): boolean => outputLocks > 0;

/**
 * Keep the active canvas fixed while `task` runs: the task reads the active canvas's layers, so a
 * switch in the middle would mix two designs.
 */
export const withCanvasLocked = async <T>(task: () => Promise<T> | T): Promise<T> => {
  outputLocks += 1;

  try {
    return await task();
  } finally {
    outputLocks -= 1;
  }
};

/** Whether the editor can show another canvas now */
export const canSwitchCanvas = (): boolean =>
  !isCanvasSwitchLocked() && useCanvasStore.getState().mode === CanvasMode.Draw && !isInnerEngravingActive();

/** Whether canvases can be added to the open document now */
export const canAddCanvas = (): boolean => canSwitchCanvas() && !getAddCanvasBlocker();

/**
 * Leave whatever the editor is in the middle of on the current canvas: a text edit is committed
 * (with its own undo step), node editing ends and nothing stays selected.
 */
export const prepareCanvasChange = (): void => {
  if (textActions.isEditing) textActions.toSelectMode();

  if (getMouseMode() === 'pathedit') clickSelect(false);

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

  if (!canSwitchCanvas()) return false;

  prepareCanvasChange();

  const switched = layerManager.setActiveCanvas(canvasId);

  if (switched) afterCanvasChange();

  return switched;
};

const getCanvases = (): CanvasRecord[] => useCanvasesStore.getState().canvases;

/**
 * Store `records` as the document's registry, as one undoable change inside `batchCmd`. A plain
 * single default canvas has no registry element at all.
 */
const writeCanvasRecords = (records: CanvasRecord[], batchCmd: IBatchCommand): void => {
  const svgContent = getSvgContent();

  if (!svgContent) return;

  const metadata = findCanvasMetadata(svgContent);
  const shouldStore = needsCanvasMetadata(records, formatDefaultCanvasName(1));

  if (!shouldStore) {
    if (metadata) {
      const { nextSibling, parentNode } = metadata;

      metadata.remove();
      batchCmd.addSubCommand(new history.RemoveElementCommand(metadata, nextSibling, parentNode!));
    }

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

/** The first free localized "Layer N" in the whole document */
const getNewLayerName = (): string => {
  const base = i18n.lang.beambox.right_panel.layer_panel.layers.layer;
  let i = 1;

  while (layerManager.hasLayer(`${base} ${i}`)) i += 1;

  return `${base} ${i}`;
};

/**
 * Add a canvas after the active one and show it, with one new layer to draw on (document defaults,
 * shown, unlocked). One undo step removes both and shows the previous canvas again.
 */
export const addCanvas = (): null | string => {
  if (!canAddCanvas()) return null;

  const canvases = getCanvases();
  const previousId = layerManager.getActiveCanvasId();
  const id = generateCanvasId(canvases.map((canvas) => canvas.id));
  const name = getNextCanvasName(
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
  createLayer(getNewLayerName(), { initConfig: true, parentCmd: batchCmd });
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

  if (!target) return 'unchanged';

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
  getAddCanvasBlocker,
  prepareCanvasChange,
  renameCanvas,
  switchCanvas,
  withCanvasLocked,
};
