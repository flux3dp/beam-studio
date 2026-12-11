/**
 * Which canvas an undo step belongs to (docs/prd/multi-canvas.md, "Canvas actions and history").
 * Kept in memory beside the history, never in the commands' own state or the file: an ordinary
 * edit remembers the canvas it was made on, a structural step (Add, Delete, Move to canvas) the
 * canvas shown before and after it. Undo and Redo then show the canvas the step affects.
 */
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';

const origins = new WeakMap<object, string>();
const navigations = new WeakMap<object, { after: string; before: string }>();

/** Called when a step enters the history: it was made on the active canvas */
export const recordCommandCanvas = (command: object): void => {
  if (!origins.has(command)) origins.set(command, useCanvasesStore.getState().activeCanvasId);
};

/** A structural step: Undo shows `before`, Redo shows `after` */
export const setCommandCanvasNavigation = (command: object, before: string, after: string): void => {
  navigations.set(command, { after, before });
};

export const getUndoCanvas = (command: null | object | undefined): string | undefined =>
  command ? (navigations.get(command)?.before ?? origins.get(command)) : undefined;

export const getRedoCanvas = (command: null | object | undefined): string | undefined =>
  command ? (navigations.get(command)?.after ?? origins.get(command)) : undefined;
