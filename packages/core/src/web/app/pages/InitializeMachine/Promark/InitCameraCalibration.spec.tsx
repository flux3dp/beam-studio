import React from 'react';

import { render } from '@testing-library/react';

jest.mock('@core/app/actions/dialog-controller', () => ({ popDialogById: jest.fn() }));

let mockProps: { onBack: () => void; onClose: (completed?: boolean) => void };

jest.mock('@core/app/components/dialogs/camera/PromarkCalibration', () => (props) => {
  mockProps = props;

  return <div>Mock PromarkCalibration</div>;
});

jest.mock('@core/helpers/device/promark/promark-data-store', () => ({ get: jest.fn() }));
jest.mock('@core/helpers/device/promark/promark-info', () => ({ getSerial: () => 'serial' }));
jest.mock('@core/helpers/device-master', () => ({ currentDevice: null }));

const mockCompleteSetup = jest.fn();

jest.mock('../utils/exitSetup', () => ({
  completeSetup: (...args) => mockCompleteSetup(...args),
}));

import { useInitializeMachineStore } from '../store';

import InitCameraCalibration from './InitCameraCalibration';

describe('test InitializeMachine InitCameraCalibration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test.each([true, false])('finishing calibration finishes setup with first run = %s', (wasFirstRun) => {
    useInitializeMachineStore.setState({ wasFirstRun });
    render(<InitCameraCalibration />);

    mockProps.onClose(true);
    expect(mockCompleteSetup).toHaveBeenCalledTimes(1);
    expect(mockCompleteSetup).toHaveBeenCalledWith(wasFirstRun);
  });

  test('closing without completing goes back', () => {
    const back = jest.spyOn(window.history, 'back').mockImplementation(() => {});

    render(<InitCameraCalibration />);

    mockProps.onClose(false);
    mockProps.onBack();
    expect(back).toHaveBeenCalledTimes(2);
    expect(mockCompleteSetup).not.toHaveBeenCalled();
    back.mockRestore();
  });
});
