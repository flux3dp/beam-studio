import { create } from 'zustand';

import type { ModelAnnotation } from '@core/app/constants/workarea-constants';

type State = {
  modelAnnotation: ModelAnnotation;
  /** read before the device is stored, for exits that come after it (Promark settings and calibration) */
  wasFirstRun: boolean;
};

type Action = {
  set: <K extends keyof State>(key: K, value: State[K]) => void;
};

export const useInitializeMachineStore = create<Action & State>((set) => ({
  modelAnnotation: {},
  set: (key, value) => set({ [key]: value }),
  wasFirstRun: false,
}));
