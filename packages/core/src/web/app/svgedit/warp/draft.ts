import { create } from 'zustand';

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';

import type { Mode } from './utils/field';
import { identityMatrix } from './utils/shear';
import type { Matrix } from './utils/shear';

export interface Draft {
  angles?: [number, number];
  element: SVGElement;
  grip?: boolean;
  mode: Mode;
}

export const useWarpDraft = create<{
  draft: Draft | null;
  generation: number;
  host: HTMLDivElement | null;
  matrix: Matrix;
  released: boolean;
}>(() => ({
  draft: null,
  generation: 0,
  host: null,
  matrix: identityMatrix,
  released: false,
}));

export function cancelWarp(): boolean {
  if (!useWarpDraft.getState().draft) return false;

  document.getElementById('warp-original-visibility')?.remove();
  document.getElementById('warp-overlay')?.setAttribute('visibility', 'hidden');
  useWarpDraft.setState({ draft: null });

  if (['shear', 'warp'].includes(useCanvasStore.getState().mouseMode)) useCanvasStore.setState({ mouseMode: 'select' });

  return true;
}

interface DraftEditor {
  /** Bakes the draft as one undo step. False when it cannot: a folded mesh, or a bitmap still being computed. */
  apply: () => boolean;
  changed: boolean;
}

let editor: DraftEditor | null = null;

export const setWarpEditor = (next: DraftEditor | null): void => {
  editor = next;
};

/**
 * Ends the mode because the user went on to something else (another tool, saving, a job). What they dragged is
 * kept, as it is when leaving node editing: the file or the job is then what the bed was showing, and one Undo
 * takes it back. Cancelling is for Esc, Cancel, Undo and changes that take the artwork away.
 */
export function finishWarp(): boolean {
  if (!useWarpDraft.getState().draft) return false;

  if (editor?.changed) editor.apply();

  cancelWarp();

  return true;
}

/**
 * A press on the bed that no handle took. Returns false when it goes no further: within the mesh it is a
 * handle missed by a few pixels, and a draft that cannot be applied yet must not be lost to a click.
 */
export function leaveWarpAt({ clientX, clientY }: { clientX: number; clientY: number }): boolean {
  const rects = Array.from(document.querySelectorAll('#warp-overlay [role="button"]'), (handle) =>
    handle.getBoundingClientRect(),
  );

  if (
    rects.length > 0 &&
    clientX >= Math.min(...rects.map((r) => r.left)) &&
    clientX <= Math.max(...rects.map((r) => r.right)) &&
    clientY >= Math.min(...rects.map((r) => r.top)) &&
    clientY <= Math.max(...rects.map((r) => r.bottom))
  ) {
    return false;
  }

  if (editor?.changed && !editor.apply()) return false;

  cancelWarp();

  return true;
}

export function beginWarp(draft: Draft) {
  cancelWarp();
  useWarpDraft.setState((state) => ({
    draft,
    generation: state.generation + 1,
    matrix: identityMatrix,
    released: false,
  }));
  useCanvasStore.setState({ mouseMode: draft.grip ? 'shear' : draft.angles ? 'select' : 'warp' });
}

export const setWarpPanelHost = (host: HTMLDivElement | null) => {
  useWarpDraft.setState({ host });
};
