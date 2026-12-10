import React from 'react';

import { render } from '@testing-library/react';

import CalibrationDataMissingError from './CalibrationDataMissingError';
import handlePreviewSetupError from './handlePreviewSetupError';

const mockPopUp = jest.fn();
const mockPopUpError = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: any[]) => mockPopUp(...args),
  popUpError: (...args: any[]) => mockPopUpError(...args),
}));

const mockShowCalibrateCamera = jest.fn();

jest.mock('@core/app/actions/dialog-controller', () => ({
  showCalibrateCamera: (...args: any[]) => mockShowCalibrateCamera(...args),
}));

const mockBackUpCalibrationData = jest.fn();

jest.mock('@core/helpers/device/camera/backUpCalibrationData', () => ({
  backUpCalibrationData: (...args: any[]) => mockBackUpCalibrationData(...args),
}));

const mockWithErrorReportConsent = jest.fn();

jest.mock('@core/helpers/error-report/consent', () => ({
  withErrorReportConsent: (...args: any[]) => mockWithErrorReportConsent(...args),
}));

const device = { model: 'fbm2', name: 'beamo II', uuid: 'uuid' } as any;

describe('test handlePreviewSetupError', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockWithErrorReportConsent.mockImplementation((alert) => alert);
  });

  it('should offer calibration as the only primary action when calibration data is missing', () => {
    handlePreviewSetupError(device, new CalibrationDataMissingError());

    expect(mockPopUp).toHaveBeenCalledTimes(1);

    const { buttons, footerLayout } = mockPopUp.mock.calls[0][0];

    expect(buttons.map(({ label }) => label)).toEqual(['Cancel', 'Import Calibration Data', 'Calibrate Camera']);
    expect(buttons.filter(({ type }) => type === 'primary').map(({ label }) => label)).toEqual(['Calibrate Camera']);
    expect(footerLayout).toBe('stack-below-600');

    buttons[2].onClick();
    expect(mockShowCalibrateCamera).toHaveBeenCalledWith(device, { isAdvanced: true });
    buttons[1].onClick();
    expect(mockBackUpCalibrationData).toHaveBeenCalledWith(device, 'upload');
  });

  it('should move the camera WS error into technical details', () => {
    handlePreviewSetupError(device, new Error('Camera WS closed unexpectedly'));

    expect(mockWithErrorReportConsent).toHaveBeenCalledWith(expect.anything(), { device, errorCode: '#803' });

    const alert = mockPopUpError.mock.calls[0][0];

    expect(alert.message).toMatch(/^#803 Beam Studio couldn't connect to the machine's camera\./);
    expect(alert.message).not.toContain('Camera WS');

    const { container } = render(<>{alert.children}</>);

    expect(container.querySelector('details summary')).toHaveTextContent('Technical details');
    expect(container.querySelector('details pre')).toHaveTextContent('Camera WS closed unexpectedly');
  });

  it('should move other start errors into technical details', () => {
    handlePreviewSetupError(device, { reason: 'busy' });

    const alert = mockPopUpError.mock.calls[0][0];

    expect(alert.message).toMatch(/^#803 Failed to start preview mode/);
    expect(alert.message).not.toContain('busy');

    const { container } = render(<>{alert.children}</>);

    expect(container.querySelector('details pre')).toHaveTextContent('{"reason":"busy"}');
  });

  it('should render no technical details when there is no raw error', () => {
    const error = new Error('placeholder');

    error.message = '';
    handlePreviewSetupError(device, error);

    const alert = mockPopUpError.mock.calls[0][0];
    const { container } = render(<>{alert.children}</>);

    expect(container.querySelector('details')).toBeNull();
  });
});
