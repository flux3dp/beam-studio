import { useDocumentStore } from '@core/app/stores/documentStore';

import type { WorkAreaModel } from './workarea-constants';

// all unit in mm
export interface RotaryConstants {
  boundary?: number[];
  maxHeight: number;
}

/** Promark's rotary range depends on its chosen work area height (mm); 150 when none is set */
export const getPromarkRotaryConstants = (workareaHeight?: number): RotaryConstants => {
  const height = workareaHeight || 150;

  return { boundary: [0, height], maxHeight: 500 - height };
};

const rotaryConstants: { [key in WorkAreaModel]?: RotaryConstants } = {
  ado1: {
    boundary: [0, 300],
    maxHeight: 200,
  },
  fbb2: {
    boundary: [0, 375],
    maxHeight: 1625,
  },
  fbm1: {
    maxHeight: 290,
  },
  fbm2: {
    boundary: [0, 240],
    maxHeight: 290,
  },
  get fpm1() {
    return getPromarkRotaryConstants(useDocumentStore.getState()['customized-dimension']?.fpm1?.height);
  },
};

export default rotaryConstants;
