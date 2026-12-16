import type { Filter } from 'konva/lib/Node';
import { match } from 'ts-pattern';
import { create } from 'zustand';
import { combine } from 'zustand/middleware';

import type { ShapeMask } from './shapeMask/geometry';
import type { WandPreview } from './utils/getMagicWandFilter';

export interface LineItem {
  points: number[];
  restore?: boolean;
  strokeWidth: number;
}

type MagicWandOperation = {
  filter: Filter;
  mode: 'magicWand';
};

type EraserOperation = {
  line: LineItem;
  mode: 'eraser';
};

type CornerRadiusOperation = {
  mode: 'cornerRadius';
  newValue: number;
  oldValue: number;
};

type ShapeMaskOperation = {
  mode: 'shapeMask';
  newValue: null | ShapeMask;
  oldValue: null | ShapeMask;
};

type HistoryOperation = CornerRadiusOperation | EraserOperation | MagicWandOperation | ShapeMaskOperation;

interface HistoryState {
  index: number;
  operations: HistoryOperation[];
}

interface State {
  brushMode: 'erase' | 'restore';
  brushSize: number;
  /**
   * cornerRadius for displaying
   */
  cornerRadius: number;
  /**
   * cornerRadius for history operations, would not update until the operation is completed
   * (e.g. release slider)
   */
  currentCornerRadius: number;
  currentLine: LineItem | null;
  filters: Filter[];
  history: HistoryState;
  lines: LineItem[];
  restoreMiss: boolean;
  restoreSize: number;
  shapeMask: null | ShapeMask;
  tolerance: number;
  wandPreview: null | WandPreview;
}

const getDefaultState = (): State => ({
  brushMode: 'erase',
  brushSize: 20,
  cornerRadius: 0,
  currentCornerRadius: 0,
  currentLine: null,
  filters: [],
  history: { index: 0, operations: [] },
  lines: [],
  restoreMiss: false,
  restoreSize: 36,
  shapeMask: null,
  tolerance: 40,
  wandPreview: null,
});

export const getBrushSize = (state: State): number =>
  state.brushMode === 'restore' ? state.restoreSize : state.brushSize;

interface ImageEditPanelStore extends State {
  addFilter: (filter: Filter) => void;
  addLine: (line: LineItem) => void;
  lineFinish: (changed?: boolean) => void;
  lineMove: (x: number, y: number) => void;
  lineStart: (line: LineItem) => void;
  redo: () => void;
  resetState: () => void;
  setBrushMode: (mode: State['brushMode']) => void;
  setBrushSize: (value: number) => void;
  setCornerRadius: (value: number, addToHistory?: boolean) => void;
  setShapeMask: (value: null | ShapeMask) => void;
  setTolerance: (value: number) => void;
  setWandPreview: (preview: null | WandPreview) => void;
  undo: () => void;
}

const addItemToHistory = (history: HistoryState, item: HistoryOperation): HistoryState => {
  const { index, operations } = history;

  operations.length = index;
  operations.push(item);

  return { index: index + 1, operations };
};

export const useImageEditPanelStore = create<ImageEditPanelStore>(
  combine(getDefaultState(), (set) => ({
    addFilter: (filter: Filter) =>
      set((state) => {
        const { filters, history } = state;
        const operation: HistoryOperation = { filter, mode: 'magicWand' };
        const newHistory = addItemToHistory(history, operation);

        return { filters: [...filters, filter], history: newHistory, wandPreview: null };
      }),
    addLine: (line: LineItem) =>
      set((state) => {
        const { history, lines } = state;
        const operation: HistoryOperation = { line, mode: 'eraser' };
        const newHistory = addItemToHistory(history, operation);

        return { history: newHistory, lines: [...lines, line] };
      }),
    lineFinish: (changed = true) =>
      set((state) => {
        const { currentLine, history, lines } = state;

        if (!currentLine) return state;

        if (!changed) return { currentLine: null, restoreMiss: Boolean(currentLine.restore) };

        const operation: HistoryOperation = {
          line: currentLine,
          mode: 'eraser',
        };
        const newHistory = addItemToHistory(history, operation);
        const newLines = [...lines, currentLine];

        return { currentLine: null, history: newHistory, lines: newLines };
      }),
    lineMove: (x: number, y: number) =>
      set((state) => {
        const { currentLine } = state;

        if (!currentLine) return state;

        if (
          currentLine.points[currentLine.points.length - 2] === x &&
          currentLine.points[currentLine.points.length - 1] === y
        ) {
          return state;
        }

        return { currentLine: { ...currentLine, points: currentLine.points.concat([x, y]) } };
      }),
    lineStart: (line: LineItem) =>
      set((state) => ({
        // Commit history only after confirming that the stroke changes pixels.
        currentLine: state.brushMode === 'restore' ? { ...line, restore: true } : line,
        restoreMiss: false,
      })),
    redo: () =>
      set((state) => {
        const { currentLine, filters, history, lines } = state;

        if (history.index >= history.operations.length || currentLine) return state;

        const nextOperation = history.operations[history.index];
        const newHistory = { ...history, index: history.index + 1 };

        return match(nextOperation)
          .with({ mode: 'magicWand' }, ({ filter }) => {
            filters.push(filter);

            return { filters: [...filters], history: newHistory, wandPreview: null };
          })
          .with({ mode: 'eraser' }, ({ line }) => {
            return { history: newHistory, lines: [...lines, line], restoreMiss: false, wandPreview: null };
          })
          .with({ mode: 'cornerRadius' }, ({ newValue }) => {
            return {
              cornerRadius: newValue,
              currentCornerRadius: newValue,
              history: newHistory,
              wandPreview: null,
            };
          })
          .with({ mode: 'shapeMask' }, ({ newValue }) => ({
            history: newHistory,
            shapeMask: newValue,
            wandPreview: null,
          }))
          .exhaustive();
      }),
    resetState: () => set(getDefaultState()),
    setBrushMode: (brushMode: State['brushMode']) =>
      set((state) => {
        if (state.currentLine || (brushMode === 'restore' && !state.lines.length)) return state;

        return { brushMode, restoreMiss: false };
      }),
    setBrushSize: (value: number) =>
      set((state) => (state.brushMode === 'restore' ? { restoreSize: value } : { brushSize: value })),
    setCornerRadius: (value: number, addToHistory = true) =>
      set((state) => {
        const { currentCornerRadius, history } = state;

        if (!addToHistory) return { cornerRadius: value };

        if (currentCornerRadius === value) return state;

        const operation: HistoryOperation = {
          mode: 'cornerRadius',
          newValue: value,
          oldValue: currentCornerRadius,
        };
        const newHistory = addItemToHistory(history, operation);

        return { cornerRadius: value, currentCornerRadius: value, history: newHistory };
      }),
    setShapeMask: (shapeMask) =>
      set((state) => {
        if (shapeMask?.shape === state.shapeMask?.shape || state.currentLine) return state;

        const history = addItemToHistory(state.history, {
          mode: 'shapeMask',
          newValue: shapeMask,
          oldValue: state.shapeMask,
        });

        return { history, shapeMask, wandPreview: null };
      }),
    setTolerance: (value: number) => set({ tolerance: value }),
    setWandPreview: (wandPreview: null | WandPreview) => set({ wandPreview }),
    undo: () =>
      set((state) => {
        const { currentLine, filters, history, lines } = state;

        if (history.index === 0 || currentLine) return state;

        const lastOperation = history.operations[history.index - 1];
        const newHistory = { ...history, index: history.index - 1 };

        return match(lastOperation)
          .with({ mode: 'magicWand' }, () => {
            filters.pop();

            return { filters: [...filters], history: newHistory, wandPreview: null };
          })
          .with({ mode: 'eraser' }, () => {
            return {
              brushMode: lines.length === 1 ? 'erase' : state.brushMode,
              history: newHistory,
              lines: lines.slice(0, -1),
              restoreMiss: false,
              wandPreview: null,
            };
          })
          .with({ mode: 'cornerRadius' }, ({ oldValue }) => {
            return {
              cornerRadius: oldValue,
              currentCornerRadius: oldValue,
              history: newHistory,
              wandPreview: null,
            };
          })
          .with({ mode: 'shapeMask' }, ({ oldValue }) => ({
            history: newHistory,
            shapeMask: oldValue,
            wandPreview: null,
          }))
          .exhaustive();
      }),
  })),
);
