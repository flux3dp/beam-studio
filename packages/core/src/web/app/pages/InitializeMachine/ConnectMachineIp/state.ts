import { TestState } from '@core/app/constants/connection-test';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

export type State = {
  countDownDisplay: number;
  device: IDeviceInfo | null;
  /** The test stopped because another machine answered at the address of the one expected */
  identityChanged?: boolean;
  /** Display only: the optional camera check is taking long */
  isCameraSlow: boolean;
  testState: TestState;
};

export const initialState: State = {
  countDownDisplay: 0,
  device: null,
  isCameraSlow: false,
  testState: TestState.NONE,
};
