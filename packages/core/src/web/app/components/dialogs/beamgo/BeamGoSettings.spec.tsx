import React from 'react';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import type { IDeviceInfo } from '@core/interfaces/IDevice';

import BeamGoSettings from './BeamGoSettings';

const mockBeamGoAction = jest.fn();

jest.mock('@core/helpers/device/beamgo/api', () => ({
  beamGoAction: (...args: unknown[]) => mockBeamGoAction(...args),
}));

const mockSetBeamGoWatt = jest.fn();

jest.mock('@core/helpers/device/beamgo/settings', () => ({
  getBeamGoWatt: () => 10,
  setBeamGoWatt: (...args: unknown[]) => mockSetBeamGoWatt(...args),
}));

const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: unknown[]) => mockOpenMessage(...args) },
  MessageLevel: { SUCCESS: 'success' },
}));

// The real modules pull in device-master and its camera/p-queue chain; only showBeamGoSettings uses them.
jest.mock('@core/helpers/device-master', () => ({}));
jest.mock('@core/helpers/check-device-status', () => jest.fn());
jest.mock('@core/app/actions/dialog-controller', () => ({}));

const device = { model: 'fbg1', name: 'BeamGo-1', serial: 'SN1', uuid: 'beamgo', version: 'V2.0.79' } as IDeviceInfo;
const calibration = {
  bucketX: 1,
  bucketY: 1,
  fieldMm: 90,
  paralleX: 1,
  paralleY: 1,
  reverseX: false,
  reverseY: false,
  scaleX: 0.85,
  scaleY: 0.85,
  swapXY: false,
  trapeX: 1,
  trapeY: 1,
};

const respond = (writeResult: Record<string, unknown>) =>
  mockBeamGoAction.mockImplementation(async (_device, action: string) => {
    if (action === 'getSafetySettings') return { doorCheck: true, mask: 255, success: true, tiltCheck: true };

    if (action === 'getCalibration') return { ...calibration, success: true };

    if (action === 'getDeviceInfo') return { success: true };

    return writeResult;
  });

const clickSave = async () => {
  // While loading, antd prefixes the accessible name with its spinner icon ("loading Save").
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).not.toBeDisabled(), { timeout: 15000 });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
};

// The antd calibration form (11 inputs) renders slowly in jsdom.
jest.setTimeout(30000);

describe('BeamGoSettings', () => {
  beforeEach(() => jest.clearAllMocks());

  it('closes after the safety settings are saved', async () => {
    respond({ doorCheck: false, mask: 253, success: true, tiltCheck: true });

    const onClose = jest.fn();

    render(<BeamGoSettings device={device} onClose={onClose} />);
    await clickSave();

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    // nothing edited, nothing sent
    expect(mockBeamGoAction).toHaveBeenCalledWith(device, 'setSafetySettings', {});
    expect(mockSetBeamGoWatt).toHaveBeenCalledWith('SN1', 10);
    expect(mockOpenMessage).not.toHaveBeenCalled();
  });

  it('stays open and shows the error when the safety save fails', async () => {
    respond({ error: 'JOB_RUNNING', success: false });

    const onClose = jest.fn();

    render(<BeamGoSettings device={device} onClose={onClose} />);
    await clickSave();

    expect(await screen.findByText('Error: JOB_RUNNING')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(mockSetBeamGoWatt).not.toHaveBeenCalled();
  });

  it('keeps calibration open after saving so the backup can be restored', async () => {
    respond({ backupHex: 'aa', readback: { ...calibration, scaleX: 0.86 }, success: true });

    const onClose = jest.fn();

    render(<BeamGoSettings calibration device={device} onClose={onClose} />);
    await clickSave();

    await waitFor(() => expect(mockOpenMessage).toHaveBeenCalledWith({ content: 'Saved', level: 'success' }));
    expect(screen.getByRole('button', { name: 'Restore Previous Values' })).toBeInTheDocument();
    expect(mockOpenMessage).toHaveBeenCalledWith({ content: 'Saved', level: 'success' });
    expect(onClose).not.toHaveBeenCalled();
  });
  it('sends only the swap, then nothing, then the first backup on restore', async () => {
    const swapped = { ...calibration, swapXY: true };
    const first = { backupHex: 'aa', backupLens: { swapXY: false }, readback: swapped, success: true };

    mockBeamGoAction.mockImplementation(async (_device, action: string) => {
      if (action === 'getCalibration') return { ...calibration, scaleY: 0.9, success: true };

      if (action === 'getDeviceInfo') return { success: true };

      return mockBeamGoAction.mock.calls.filter((call) => call[1] === 'setCalibration').length > 1
        ? { ...first, backupHex: 'bb' }
        : first;
    });

    render(<BeamGoSettings calibration device={device} onClose={jest.fn()} />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).not.toBeDisabled(), { timeout: 15000 });
    fireEvent.click(screen.getAllByRole('switch')[0]);
    await clickSave();
    // the form moved scaleX and scaleY itself, as the machine will: neither is an edit
    await waitFor(() => expect(mockBeamGoAction).toHaveBeenCalledWith(device, 'setCalibration', { swapXY: true }));

    await clickSave();
    await waitFor(() => expect(mockBeamGoAction).toHaveBeenCalledWith(device, 'setCalibration', {}));

    fireEvent.click(screen.getByRole('button', { name: 'Restore Previous Values' }));
    await waitFor(() =>
      expect(mockBeamGoAction).toHaveBeenCalledWith(device, 'restoreCalibration', {
        lens: first.backupLens,
        rawHex: 'aa',
      }),
    );
  });

  it('after a failed write the next save starts from what the machine holds now', async () => {
    let reads = 0;

    mockBeamGoAction.mockImplementation(async (_device, action: string) => {
      // second read: another window turned reverseY on, the failed write left reverseX on
      if (action === 'getCalibration') {
        reads += 1;

        return { ...calibration, ...(reads > 1 && { reverseX: true, reverseY: true }), success: true };
      }

      if (action === 'getDeviceInfo') return { success: true };

      const failed = !mockBeamGoAction.mock.calls.some(
        (call) => call[1] === 'setCalibration' && call !== mockBeamGoAction.mock.lastCall,
      );

      return failed
        ? { backupHex: 'aa', error: 'CANCELLED', readback: calibration, success: false }
        : { readback: calibration, success: true };
    });

    render(<BeamGoSettings calibration device={device} onClose={jest.fn()} />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).not.toBeDisabled(), { timeout: 15000 });
    fireEvent.click(screen.getAllByRole('switch')[1]);
    await clickSave();
    await waitFor(() => expect(mockBeamGoAction).toHaveBeenCalledWith(device, 'setCalibration', { reverseX: true }));
    expect(await screen.findByText(/CANCELLED/)).toBeInTheDocument();

    // set back by hand: an edit now, and reverseY is not sent back
    fireEvent.click(screen.getAllByRole('switch')[1]);
    await clickSave();
    await waitFor(() => expect(mockBeamGoAction).toHaveBeenCalledWith(device, 'setCalibration', { reverseX: false }));
  });

  it('shows the readback error and restores the pre-write values', async () => {
    const backupLens = { fieldMm: 90, reverseX: false, reverseY: false, swapXY: false };

    mockBeamGoAction.mockImplementation(async (_device, action: string) => {
      if (action === 'getCalibration') return { ...calibration, success: true };

      if (action === 'getDeviceInfo') return { success: true };

      if (action === 'setCalibration') {
        return { backupHex: 'aa', backupLens, error: 'READBACK_MISMATCH', readback: calibration, success: false };
      }

      return { readback: calibration, success: true };
    });

    const onClose = jest.fn();

    render(<BeamGoSettings calibration device={device} onClose={onClose} />);
    await clickSave();

    expect(await screen.findByText(/Could not verify the saved values.*\(READBACK_MISMATCH\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Restore Previous Values' }));

    await waitFor(() =>
      expect(mockBeamGoAction).toHaveBeenCalledWith(device, 'restoreCalibration', { lens: backupLens, rawHex: 'aa' }),
    );
    await waitFor(() => expect(screen.queryByText(/READBACK_MISMATCH/)).not.toBeInTheDocument());
    expect(onClose).not.toHaveBeenCalled();
  });
});
