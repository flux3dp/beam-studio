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
