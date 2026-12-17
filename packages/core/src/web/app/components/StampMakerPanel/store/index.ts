import { create } from 'zustand';

import type { StampOptions } from './types';

const defaults: StampOptions = {
  bevelRadius: 0.35,
  binary: true,
  cutLine: false,
  horizontalFlip: true,
  inverted: true,
  margin: 0,
  paddingInk: false,
  paddingWidth: 0,
  profile: 'linear',
  threshold: 128,
  widening: 0,
};

interface Store {
  history: { index: number; operations: StampOptions[] };
  initial: StampOptions;
  options: StampOptions;
  redo: () => void;
  resetState: (threshold?: number) => void;
  restore: () => void;
  undo: () => void;
  update: (patch: Partial<StampOptions>) => void;
}

const firstState = (threshold = defaults.threshold) => {
  const initial = { ...defaults, threshold };

  return { history: { index: 0, operations: [] }, initial, options: initial };
};

// A revision stores only its parameters. Undo must never retain canvases or pixel buffers.
export const useStampMakerPanelStore = create<Store>((set, get) => ({
  ...firstState(),
  redo: () =>
    set(({ history }) => {
      const { index, operations } = history;

      return index < operations.length ? { history: { index: index + 1, operations }, options: operations[index] } : {};
    }),
  resetState: (threshold) => set(firstState(threshold)),
  restore: () => get().update(get().initial),
  undo: () =>
    set(({ history, initial }) => {
      const { index, operations } = history;

      return index > 0 ? { history: { index: index - 1, operations }, options: operations[index - 2] ?? initial } : {};
    }),
  update: (patch) =>
    set(({ history, options }) => {
      if (!Object.keys(patch).some((key) => options[key as keyof StampOptions] !== patch[key as keyof StampOptions])) {
        return {};
      }

      const next = { ...options, ...patch };
      const operations = [...history.operations.slice(0, history.index), next];

      return { history: { index: operations.length, operations }, options: next };
    }),
}));
