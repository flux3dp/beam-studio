import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import type { IDeviceInfo } from '@core/interfaces/IDevice';

import type { BeamGoTest } from './useBeamGoConnectionTest';

import ConnectBeamGo from '.';

const mockStart = jest.fn();
let mockTest: BeamGoTest;

// Not requireActual: the real hook imports device-master and its camera/p-queue chain.
jest.mock('./useBeamGoConnectionTest', () => ({
  isBeamGoTesting: (test: BeamGoTest) => ['discover', 'select', 'swiftray'].includes(test.step),
  useBeamGoConnectionTest: () => ({ start: mockStart, test: mockTest }),
}));

const mockFinishWithDevice = jest.fn();

jest.mock('../ConnectMachineIp/utils/finishWithDevice', () => ({
  finishWithDevice: (...args: unknown[]) => mockFinishWithDevice(...args),
}));

const mockShowLoadingWindow = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({ showLoadingWindow: () => mockShowLoadingWindow() }));
jest.mock('@core/helpers/hashHelper', () => ({ getHomePage: () => '#/studio/beambox' }));

const mockDownloadErrorLog = jest.fn();

jest.mock('@core/helpers/output-error', () => ({ downloadErrorLog: () => mockDownloadErrorLog() }));

const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({ open: (...args: unknown[]) => mockOpen(...args) }));

const beamGo = { model: 'fbg1', name: 'BeamGo-1', uuid: 'beamgo', version: 'V2.0.79' } as IDeviceInfo;

describe('ConnectBeamGo', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('disables Next while testing and shows only BeamGo steps', () => {
    mockTest = { countDown: 25, step: 'discover' };

    const { container, getByText, queryByText } = render(<ConnectBeamGo />);

    expect(container.querySelector('#beamgo-service-info')!.textContent).toBe('Checking USB service... OK ✅');
    expect(container.querySelector('#beamgo-device-info')!.textContent).toBe('Looking for BeamGo... 25s');
    // No IP or camera step, unlike the shared USB/IP page
    expect(queryByText(/camera/i)).toBeNull();
    expect(queryByText(/IP/)).toBeNull();
    expect(getByText('Next').className).toMatch(/disabled/);
    expect(container.querySelector('#beamgo-failure')).toBeNull();
  });

  test('B: not found shows the BeamGo checklist and Retry restarts the test', () => {
    mockTest = { failure: 'not-found', step: 'failed' };

    const { container, getByText } = render(<ConnectBeamGo />);

    expect(container.querySelector('#beamgo-device-info')!.textContent).toBe('Looking for BeamGo... Fail');
    expect(getByText('BeamGo is plugged directly into the computer, not through a USB hub or dock.')).toBeTruthy();
    // No link to the legacy network troubleshooting article
    expect(container.querySelector('#beamgo-failure a')).toBeNull();
    fireEvent.click(getByText('Retry'));
    expect(mockStart).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['swiftray', 'Beam Studio could not reach its USB service. Restart Beam Studio and try again.'],
    [
      'connect',
      'BeamGo was found, but connecting to it failed. Unplug the USB cable, plug it back in, then click Retry.',
    ],
  ] as const)('%s failure shows its own message and never offers Finish', (failure, message) => {
    mockTest = { device: beamGo, failure, step: 'failed' };

    const { container, getByText, queryByText } = render(<ConnectBeamGo />);

    expect(getByText(message)).toBeTruthy();
    expect(queryByText('Start Creating!')).toBeNull();
    expect(getByText('Retry')).toBeTruthy();
    // Only an unreachable Swiftray points to support; the others are fixed at the machine
    expect(!!container.querySelector('#beamgo-export-report')).toBe(failure === 'swiftray');
  });

  test('A: a persistent Swiftray failure can export a bug report and contact support', () => {
    mockTest = { failure: 'swiftray', step: 'failed' };

    const { getByText } = render(<ConnectBeamGo />);

    expect(getByText('If this keeps happening, export a bug report and send it to our support team.')).toBeTruthy();
    fireEvent.click(getByText('Export Bug Report'));
    expect(mockDownloadErrorLog).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText('Contact Support'));
    expect(mockOpen).toHaveBeenCalledWith('https://support.flux3dp.com/hc/en-us/requests/new');
  });

  test('completed shows the firmware and finishes with the device', async () => {
    mockTest = { device: beamGo, step: 'completed' };

    const reload = jest.fn();

    Object.defineProperty(window, 'location', { value: { ...window.location, hash: '', reload }, writable: true });

    const { container, getByText } = render(<ConnectBeamGo />);

    expect(container.textContent).toContain('V2.0.79');
    await act(async () => {
      fireEvent.click(getByText('Start Creating!'));
    });
    expect(mockFinishWithDevice).toHaveBeenCalledWith(beamGo);
    expect(mockShowLoadingWindow).toHaveBeenCalled();
    expect(window.location.hash).toBe('#/studio/beambox');
    expect(reload).toHaveBeenCalled();
  });
});
