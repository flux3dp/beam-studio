/**
 * Which canvas an undo step belongs to (docs/prd/multi-canvas.md, "Canvas actions and history").
 * Kept in memory beside the history, never in the commands' own state or the file: an ordinary
 * edit remembers the canvas it was made on, a structural step (Add, Delete, Move to canvas) the
 * canvas shown before and after it. Undo and Redo then show the canvas the step affects.
 */
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';

const origins = new WeakMap<object, string>();
const navigations = new WeakMap<object, { after: string; before: string; layerGroups?: Element[] }>();

/** Called when a step enters the history: it was made on the active canvas */
export const recordCommandCanvas = (command: object): void => {
  if (!origins.has(command)) origins.set(command, useCanvasesStore.getState().activeCanvasId);
};

/**
 * A structural step: Undo shows `before`, Redo shows `after`. `layerGroups`, the layers the step moved,
 * are selected again after either, in place of the shown canvas's working layer.
 */
export const setCommandCanvasNavigation = (
  command: object,
  before: string,
  after: string,
  layerGroups?: Element[],
): void => {
  navigations.set(command, { after, before, layerGroups });
};

/** The layer groups a structural step selects after Undo and Redo, if it names any */
export const getCommandLayerGroups = (command: null | object | undefined): Element[] | undefined =>
  command ? navigations.get(command)?.layerGroups : undefined;

export const getUndoCanvas = (command: null | object | undefined): string | undefined =>
  command ? (navigations.get(command)?.before ?? origins.get(command)) : undefined;

export const getRedoCanvas = (command: null | object | undefined): string | undefined =>
  command ? (navigations.get(command)?.after ?? origins.get(command)) : undefined;
