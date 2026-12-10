import { create } from 'zustand';

import type { ModelAnnotation } from '@core/app/constants/workarea-constants';

/** A machine picked from the found list on the first-run picker, to be tested on the address page */
export type PickedDevice = { ipaddr: string; uuid: string };

type State = {
  modelAnnotation: ModelAnnotation;
  pickedDevice: null | PickedDevice;
  /** read before the device is stored, for exits that come after it (Promark settings and calibration) */
  wasFirstRun: boolean;
};

type Action = {
  set: <K extends keyof State>(key: K, value: State[K]) => void;
};

export const useInitializeMachineStore = create<Action & State>((set) => ({
  modelAnnotation: {},
  pickedDevice: null,
  set: (key, value) => set({ [key]: value }),
  wasFirstRun: false,
}));
