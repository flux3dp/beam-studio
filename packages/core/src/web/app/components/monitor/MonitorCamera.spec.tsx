import React from 'react';

import { render, waitFor } from '@testing-library/react';

import MonitorCamera from './MonitorCamera';

const mockStreamCamera = jest.fn();
const mockDisconnectCamera = jest.fn();

jest.mock('@core/helpers/device-master', () => ({
  disconnectCamera: (...args: any[]) => mockDisconnectCamera(...args),
  streamCamera: (...args: any[]) => mockStreamCamera(...args),
}));

const mockUnsubscribe = jest.fn();
const mockSubscribe = jest.fn(() => ({ unsubscribe: mockUnsubscribe }));

describe('test MonitorCamera', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should subscribe to the stream and stop it on unmount', async () => {
    mockStreamCamera.mockResolvedValue({ subscribe: mockSubscribe });

    const { unmount } = render(<MonitorCamera device={{ model: 'fbm1', serial: 'serial' } as any} />);

    await waitFor(() => expect(mockSubscribe).toHaveBeenCalledTimes(1));
    unmount();
    expect(mockUnsubscribe).toHaveBeenCalledTimes(1);
    expect(mockDisconnectCamera).toHaveBeenCalledTimes(1);
  });

  it('should catch a failure to start the stream', async () => {
    const mockConsoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

    mockStreamCamera.mockRejectedValue(new Error('no camera'));

    const { unmount } = render(<MonitorCamera device={{ model: 'fbm1', serial: 'serial' } as any} />);

    await waitFor(() => expect(mockConsoleError).toHaveBeenCalledTimes(1));
    expect(mockConsoleError).toHaveBeenCalledWith('Failed to start the camera stream', expect.any(Error));
    unmount();
    expect(mockDisconnectCamera).toHaveBeenCalledTimes(1);
    mockConsoleError.mockRestore();
  });

  it('should not keep streaming when unmounted before the stream is ready', async () => {
    let resolveStream: (value: unknown) => void;

    mockStreamCamera.mockReturnValue(
      new Promise((resolve) => {
        resolveStream = resolve;
      }),
    );

    const { unmount } = render(<MonitorCamera device={{ model: 'fbm1', serial: 'serial' } as any} />);

    expect(mockStreamCamera).toHaveBeenCalledTimes(1);
    unmount();
    expect(mockDisconnectCamera).toHaveBeenCalledTimes(1);

    resolveStream({ subscribe: mockSubscribe });
    await waitFor(() => expect(mockDisconnectCamera).toHaveBeenCalledTimes(2));
    expect(mockSubscribe).not.toHaveBeenCalled();
  });
});
