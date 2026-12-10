import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import type PromarkCalibration from '@core/app/components/dialogs/camera/PromarkCalibration';

jest.mock('@core/app/actions/dialog-controller', () => ({ popDialogById: jest.fn() }));

let mockProps: Required<Pick<React.ComponentProps<typeof PromarkCalibration>, 'onBack' | 'onClose' | 'renderWrapper'>>;

jest.mock('@core/app/components/dialogs/camera/PromarkCalibration', () => (props) => {
  mockProps = props;

  return <div>Mock PromarkCalibration</div>;
});

jest.mock('@core/helpers/device/promark/promark-data-store', () => ({ get: jest.fn() }));
jest.mock('@core/helpers/device/promark/promark-info', () => ({ getSerial: () => 'FAKESN0001' }));
jest.mock('@core/helpers/device-master', () => ({ currentDevice: null }));

const mockCompleteSetup = jest.fn();

jest.mock('../utils/exitSetup', () => ({
  completeSetup: (...args) => mockCompleteSetup(...args),
}));

import { getTaskStatus, reloadMachineProgress } from '@core/helpers/machineChecklist/progress';
import storage from '@core/implementations/storage';

import { useInitializeMachineStore } from '../store';

import InitCameraCalibration from './InitCameraCalibration';

describe('test InitializeMachine InitCameraCalibration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    storage.clearAll();
    reloadMachineProgress();
  });

  test.each([true, false])('finishing calibration finishes setup with first run = %s', (wasFirstRun) => {
    useInitializeMachineStore.setState({ wasFirstRun });
    render(<InitCameraCalibration />);

    mockProps.onClose(true);
    expect(mockCompleteSetup).toHaveBeenCalledTimes(1);
    expect(mockCompleteSetup).toHaveBeenCalledWith(wasFirstRun);
    // the same machine's checklist row is done: it is not asked for again
    expect(getTaskStatus('serial:FAKESN0001', 'camera-basic')).toBe('done');
  });

  test('a checklist write that fails still finishes setup', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});

    const set = jest.spyOn(storage, 'set').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    render(<InitCameraCalibration />);
    mockProps.onClose(true);

    expect(mockCompleteSetup).toHaveBeenCalledTimes(1);
    set.mockRestore();
  });

  test('places the calibration step’s own Back action first and preserves the remaining actions', () => {
    const stepBack = jest.fn();
    const skip = jest.fn();

    render(<InitCameraCalibration />);

    const { container, getAllByRole } = render(
      mockProps.renderWrapper(
        {
          buttons: [
            { label: 'Skip', onClick: skip },
            { label: 'Zurück', onClick: stepBack },
          ],
          content: 'Adjust the camera',
          title: 'Calibration',
        },
        stepBack,
      ),
    );

    expect(container.querySelector('[aria-current="step"]')).toHaveTextContent('Promark');

    const [backButton, skipButton] = getAllByRole('button');

    expect(backButton).toHaveAccessibleName('Zurück');
    expect(skipButton).toHaveAccessibleName('Skip');
    fireEvent.click(backButton);
    expect(stepBack).toHaveBeenCalledTimes(1);
    expect(skip).not.toHaveBeenCalled();
    fireEvent.click(skipButton);
    expect(skip).toHaveBeenCalledTimes(1);
  });

  test('closing without completing goes back', () => {
    const back = jest.spyOn(window.history, 'back').mockImplementation(() => {});

    render(<InitCameraCalibration />);

    mockProps.onClose(false);
    mockProps.onBack();
    expect(back).toHaveBeenCalledTimes(2);
    expect(mockCompleteSetup).not.toHaveBeenCalled();
    // an abandoned calibration is never a success
    expect(getTaskStatus('serial:FAKESN0001', 'camera-basic')).toBe('todo');
    back.mockRestore();
  });
});
