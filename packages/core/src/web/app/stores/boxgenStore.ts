import { create } from 'zustand';
import { combine } from 'zustand/middleware';

import { DEFAULT_CONTROLLER_INCH, DEFAULT_CONTROLLER_MM } from '@core/app/constants/boxgen-constants';
import type { IController, IExportOptions } from '@core/interfaces/IBoxgen';

import { useStorageStore } from './storageStore';

export function getInitialBoxData(): IController {
  const { isInch } = useStorageStore.getState();

  return isInch ? DEFAULT_CONTROLLER_INCH : DEFAULT_CONTROLLER_MM;
}

export function getInitialPrismData(): IController {
  const defaults = getInitialBoxData();

  return { ...defaults, sides: 6, teethLength: defaults.width / 8, width: defaults.width / 2 };
}

export const DEFAULT_EXPORT_OPTIONS: IExportOptions = {
  compRadius: 0.1,
  joinOutput: false,
  textLabel: false,
};

export const useBoxgenStore = create(
  combine(
    {
      boxData: getInitialBoxData(),
      /** the layout choices of the last successful import, which the Import step reopens with */
      exportOptions: DEFAULT_EXPORT_OPTIONS,
      otherBox: undefined as IController | undefined,
    },
    (set) => ({
      reset: () => set({ boxData: getInitialBoxData(), exportOptions: DEFAULT_EXPORT_OPTIONS, otherBox: undefined }),
      setBoxData: (data: ((prev: IController) => IController) | IController) =>
        set((state) => ({
          boxData: typeof data === 'function' ? data(state.boxData) : data,
        })),
      setExportOptions: (exportOptions: IExportOptions) => set({ exportOptions }),
      switchBox: () =>
        set(({ boxData, otherBox }) => ({ boxData: otherBox ?? getInitialPrismData(), otherBox: boxData })),
      updateBoxData: (partial: Partial<IController>) => set((state) => ({ boxData: { ...state.boxData, ...partial } })),
    }),
  ),
);
