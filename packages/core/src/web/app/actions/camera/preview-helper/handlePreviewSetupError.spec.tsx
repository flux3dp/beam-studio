import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import { CameraFrameError } from '@core/helpers/api/CameraFrameError';

import CalibrationDataMissingError from './CalibrationDataMissingError';
import handlePreviewSetupError from './handlePreviewSetupError';

const mockCheckPanelFrame = jest.fn();

jest.mock('@core/helpers/device/camera/checkPanelFrame', () => ({
  checkPanelFrame: (...args: unknown[]) => mockCheckPanelFrame(...args),
}));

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

    expect(mockWithErrorReportConsent).toHaveBeenCalledWith(expect.anything(), {
      camera: expect.objectContaining({ stage: 'setup' }),
      device,
      errorCode: '#803',
    });

    const alert = mockPopUpError.mock.calls[0][0];

    expect(alert.message).toMatch(/^#803 Couldn’t connect to the camera\./);
    expect(alert.message).not.toContain('Camera WS');

    const { container } = render(<>{alert.children}</>);

    expect(container.querySelector('details summary')).toHaveTextContent('Technical details');
    expect(container.querySelector('details pre')).toHaveTextContent('Camera WS closed unexpectedly');
  });

  it('offers a manual comparison on USB with different next steps and a report-local choice', () => {
    const error = new CameraFrameError('closed', new Error('Camera WS token=secret'));

    Object.assign(error.report, { captured: 2, reconnects: 1, total: 4 });
    handlePreviewSetupError({ ...device, source: 'h2h' }, error);

    const { children, message } = mockPopUpError.mock.calls[0][0];
    const { camera } = mockWithErrorReportConsent.mock.calls[0][1];
    const { container } = render(children);

    expect(message).toMatch(/^#844/);
    expect(container).toHaveTextContent('2 / 4');
    expect(container).not.toHaveTextContent('secret');
    expect(screen.queryByText('Test one frame')).toBeNull();
    expect(screen.getByText(/When the machine is idle/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Image visible'));
    expect(screen.getByText(/Check the connection/)).toBeInTheDocument();
    expect(camera.panel).toBe('visible');
    fireEvent.click(screen.getByText('No image'));
    expect(screen.getByText(/contact FLUX support/)).toBeInTheDocument();
    expect(camera.panel).toBe('blank');
  });

  it('only requests a test after a click and cancels on close', async () => {
    let signal: AbortSignal | undefined;

    mockCheckPanelFrame.mockImplementation((_device, request) => {
      signal = request;

      return new Promise(() => {});
    });
    handlePreviewSetupError({ ...device, ipaddr: '192.168.1.10', source: 'lan' }, new CameraFrameError('invalid'));

    const { unmount } = render(mockPopUpError.mock.calls[0][0].children);

    expect(mockCheckPanelFrame).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Test one frame'));
    await screen.findByText('Connecting camera...');
    expect(mockCheckPanelFrame).toHaveBeenCalledTimes(1);
    unmount();
    expect(signal?.aborted).toBe(true);
  });

  const lan = { ...device, ipaddr: '192.168.1.10', source: 'lan' };

  it('starts with one optional photo test, reveals the panel on failure and retains the manual answer on retry', async () => {
    mockCheckPanelFrame.mockResolvedValueOnce('inconclusive').mockResolvedValueOnce('received');
    handlePreviewSetupError(lan, new CameraFrameError('invalid', undefined, 3));

    const { camera } = mockWithErrorReportConsent.mock.calls[0][1];
    const { container } = render(mockPopUpError.mock.calls[0][0].children);
    const test = screen.getByRole('button', { name: 'Test one frame' });

    expect(test).toHaveAccessibleDescription(/won’t be saved or uploaded/);
    expect(screen.queryByRole('radio')).toBeNull();
    expect(container.querySelector('details')).not.toHaveAttribute('open');
    fireEvent.click(test);
    await screen.findByText('Test inconclusive');
    expect(screen.getByLabelText('Not checked')).toBeChecked();
    expect(camera.panel).toBe('unchecked');
    fireEvent.click(screen.getByText('No image'));
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await screen.findByText('Received a readable image');
    expect(camera).toMatchObject({ panel: 'blank', test: 'received' });
    expect(screen.getByText(/contact FLUX support/)).toBeVisible();
    expect(screen.queryByText(/Check the connection/)).toBeNull();
    fireEvent.click(screen.getByText('Technical details'));
    expect(container.querySelector('details')).toHaveAttribute('open');
    expect(container.querySelector('details')).toHaveTextContent('Retry × 3');
  });

  it('lets people bypass a photo and restores the selection when the manual check is reopened', () => {
    handlePreviewSetupError(lan, new CameraFrameError('closed'));
    render(mockPopUpError.mock.calls[0][0].children);

    const toggle = screen.getByRole('button', { name: 'Check on the machine’s screen' });

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByText('Image visible'));
    fireEvent.click(toggle);
    expect(screen.queryByRole('radio')).toBeNull();
    fireEvent.click(toggle);
    expect(screen.getByLabelText('Image visible')).toBeChecked();
    expect(mockCheckPanelFrame).not.toHaveBeenCalled();
  });

  it('gives connection guidance on a decoded frame and never infers a panel answer', async () => {
    mockCheckPanelFrame.mockResolvedValueOnce('received');
    handlePreviewSetupError(lan, new CameraFrameError('closed'));
    render(mockPopUpError.mock.calls[0][0].children);
    fireEvent.click(screen.getByText('Test one frame'));
    await screen.findByText('Received a readable image');
    expect(screen.getByText(/Check the connection/)).toBeVisible();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(mockWithErrorReportConsent.mock.calls[0][1].camera).toMatchObject({ panel: 'unchecked', test: 'received' });
  });

  it('cancels a pending test without turning it into a failed test', async () => {
    mockCheckPanelFrame.mockImplementationOnce(
      (_device, signal: AbortSignal) =>
        new Promise((resolve) => signal.addEventListener('abort', () => resolve('cancelled'))),
    );
    handlePreviewSetupError(lan, new CameraFrameError('closed'));
    render(mockPopUpError.mock.calls[0][0].children);
    fireEvent.click(screen.getByText('Test one frame'));
    await screen.findByText('Connecting camera...');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await screen.findByText('Test one frame');
    expect(screen.queryByRole('radio')).toBeNull();
    expect(mockWithErrorReportConsent.mock.calls[0][1].camera.test).toBe('cancelled');
  });

  it('never suggests a machine panel on Promark', () => {
    handlePreviewSetupError({ ...device, model: 'fpm1' }, new Error('Camera WS closed'));
    render(mockPopUpError.mock.calls[0][0].children);
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByText('Test one frame')).toBeNull();
  });

  it('should move other start errors into technical details', () => {
    handlePreviewSetupError(device, { reason: 'busy' });

    const alert = mockPopUpError.mock.calls[0][0];

    expect(alert.message).toMatch(/^#803 Camera Preview couldn’t start/);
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
