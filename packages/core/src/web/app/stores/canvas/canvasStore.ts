import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';

import { CanvasMode } from '@core/app/constants/canvasMode';
import type { Hexa2RfWatt } from '@core/helpers/device/deviceStore';

import { leavePaths } from './previewNavigation';

export type CanvasMouseOperationMode =
  | 'auto-focus'
  | 'curve-engraving'
  | 'ellipse'
  | 'fit-text'
  | 'line'
  | 'measure'
  | 'path'
  | 'pathedit' // intermediate ?
  | 'polygon'
  | 'pre_preview'
  | 'preview'
  | 'preview_color'
  | 'rect'
  | 'select'
  | 'text'
  | 'textedit' // intermediate ?
  | 'warp';

/**
 * Modes that represent ongoing operations, usually intermediate states
 * Usually set mode on mouse down, and revert to previous mode on mouse up
 */
export type CanvasMouseIntermediateMode =
  | 'drag-prespray-area'
  | 'drag-rotary-axis'
  | 'multiselect'
  | 'resize'
  | 'rotate'
  | 'shear';
export type CanvasMouseMode = CanvasMouseIntermediateMode | CanvasMouseOperationMode;

export type CanvasDrawerMode =
  | 'ai-chat'
  | 'ai-generate'
  | 'element-panel'
  | 'generator'
  | 'none'
  | 'object-list'
  | 'symbols';

interface CanvasStore {
  drawerMode: CanvasDrawerMode;
  mode: CanvasMode;
  mouseMode: CanvasMouseMode;
  /** Keep a template's chosen wattage if discovery restores the remembered machine after import. */
  rfTemplateDevice?: { generation: number; uuid: string };
  setDrawerMode: (mode: CanvasDrawerMode) => void;
  setMode: (mode: CanvasMode) => void;
  setSpaceKey: (spaceKey: boolean) => void;
  /**
   * Whether the space bar is being held down — the canvas-wide "pan instead" modifier.
   *
   * Owned by `svg-editor.ts`, which listens for the key on `document`, and read by both canvases:
   * the SVG one pans on left drag, the inner engraving one swaps its orbit and pan buttons so the
   * same gesture means the same thing in 3D.
   */
  spaceKey: boolean;
  toggleDrawerMode: (mode: CanvasDrawerMode) => void;
  togglePathPreview: () => void;
  /** TODO: Laser watt for hexa rf, not sure if we should add another store for this or not? */
  watt: Hexa2RfWatt;
}

export const useCanvasStore = create(
  subscribeWithSelector<CanvasStore>((set, get) => ({
    drawerMode: 'none',
    mode: CanvasMode.Draw,
    mouseMode: 'select',
    setDrawerMode: (mode: CanvasDrawerMode) => set({ drawerMode: mode }),
    setMode: (mode: CanvasMode) => set({ mode }),
    setSpaceKey: (spaceKey: boolean) => set({ spaceKey }),
    spaceKey: false,
    toggleDrawerMode: (mode: CanvasDrawerMode) =>
      set((state) => ({ drawerMode: state.drawerMode === mode ? 'none' : mode })),
    togglePathPreview: () => {
      if (get().mode === CanvasMode.PathPreview) leavePaths(() => set({ mode: CanvasMode.Draw }));
      else set({ mode: CanvasMode.PathPreview });
    },
    watt: 30,
  })),
);
