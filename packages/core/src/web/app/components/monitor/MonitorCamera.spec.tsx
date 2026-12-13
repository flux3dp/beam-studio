import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import MonitorCamera, { FRAME_TIMEOUT } from './MonitorCamera';

const mockStreamCamera = jest.fn();
const mockDisconnectCamera = jest.fn();

jest.mock('@core/helpers/device-master', () => ({
  streamCamera: (_crop: boolean, signal: AbortSignal) => {
    signal.addEventListener('abort', mockDisconnectCamera);

    return mockStreamCamera();
  },
}));

const mockUnsubscribe = jest.fn();
let observer: { complete: () => void; error: (e: unknown) => void; next: (v: { imgBlob: Blob }) => void };
const mockSubscribe = jest.fn((o) => {
  observer = o;

  return { unsubscribe: mockUnsubscribe };
});

const device = { model: 'fbm1', serial: 'serial' } as any;
const CONNECTING = 'Connecting camera...';
const UNAVAILABLE = "Couldn't get an image from the machine camera.";

/** Push a frame and let the <img> report it loaded. */
const showFrame = () => {
  act(() => observer.next({ imgBlob: new Blob(['frame']) }));
  fireEvent.load(screen.getByRole('img', { hidden: true }));
};

const flush = () => act(async () => {});

describe('test MonitorCamera', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    global.URL.createObjectURL = jest.fn(() => 'blob:frame');
    global.URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('shows connecting first, then the image after a frame', async () => {
    mockStreamCamera.mockResolvedValue({ subscribe: mockSubscribe });

    render(<MonitorCamera device={device} />);

    expect(screen.getAllByText(CONNECTING).length).toBeGreaterThan(0);
    expect(screen.getByRole('status')).toHaveTextContent(CONNECTING);
    await flush();
    expect(mockSubscribe).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('img', { hidden: true })).toHaveClass('hidden');

    showFrame();
    expect(screen.getByRole('img', { name: 'Camera' })).not.toHaveClass('hidden');
    expect(screen.getByRole('status')).toHaveTextContent('Connected');
    expect(screen.queryByText(CONNECTING, { ignore: '[role="status"]' })).not.toBeInTheDocument();
  });

  it('subscribes to the stream and stops it on unmount', async () => {
    mockStreamCamera.mockResolvedValue({ subscribe: mockSubscribe });

    const { unmount } = render(<MonitorCamera device={device} />);

    await flush();
    expect(mockSubscribe).toHaveBeenCalledTimes(1);
    unmount();
    expect(mockUnsubscribe).toHaveBeenCalledTimes(1);
    expect(mockDisconnectCamera).toHaveBeenCalledTimes(1);
  });

  it('shows the error and Retry at once when the stream cannot start', async () => {
    mockStreamCamera.mockRejectedValue(new Error('no camera'));

    const { unmount } = render(<MonitorCamera device={device} />);

    await flush();
    expect(console.error).toHaveBeenCalledWith('Failed to start the camera stream', expect.any(Error));
    expect(screen.getAllByText(UNAVAILABLE).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(mockDisconnectCamera).toHaveBeenCalledTimes(1);
    unmount();
    expect(mockDisconnectCamera).toHaveBeenCalledTimes(1);
  });

  it('errors when no frame arrives within 8 seconds', async () => {
    mockStreamCamera.mockResolvedValue({ subscribe: mockSubscribe });

    render(<MonitorCamera device={device} />);
    await flush();

    act(() => jest.advanceTimersByTime(FRAME_TIMEOUT - 1));
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    act(() => jest.advanceTimersByTime(1));
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(mockUnsubscribe).toHaveBeenCalledTimes(1);
    expect(mockDisconnectCamera).toHaveBeenCalledTimes(1);
  });

  it('errors when the stream freezes after frames', async () => {
    mockStreamCamera.mockResolvedValue({ subscribe: mockSubscribe });

    render(<MonitorCamera device={device} />);
    await flush();

    act(() => jest.advanceTimersByTime(FRAME_TIMEOUT - 1000));
    showFrame();
    act(() => jest.advanceTimersByTime(FRAME_TIMEOUT - 1000));
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(screen.queryByRole('img', { hidden: true })).not.toBeInTheDocument();
  });

  it('errors when the stream errors or completes', async () => {
    mockStreamCamera.mockResolvedValue({ subscribe: mockSubscribe });

    render(<MonitorCamera device={device} />);
    await flush();
    act(() => observer.complete());
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('Retry starts one new attempt, even on a double click', async () => {
    mockStreamCamera.mockRejectedValueOnce(new Error('no camera'));

    render(<MonitorCamera device={device} />);
    await flush();

    mockStreamCamera.mockResolvedValue({ subscribe: mockSubscribe });

    const retry = screen.getByRole('button', { name: 'Retry' });

    fireEvent.click(retry);
    fireEvent.click(retry);
    expect(screen.getAllByText(CONNECTING).length).toBeGreaterThan(0);
    await flush();
    expect(mockStreamCamera).toHaveBeenCalledTimes(2);
    showFrame();
    expect(screen.getByRole('img', { name: 'Camera' })).toBeVisible();
  });

  it('a late result of a timed-out attempt does not disconnect the retry', async () => {
    let resolveFirst: (value: unknown) => void = () => {};

    mockStreamCamera.mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve)));

    render(<MonitorCamera device={device} />);
    act(() => jest.advanceTimersByTime(FRAME_TIMEOUT));
    expect(mockDisconnectCamera).toHaveBeenCalledTimes(1);

    mockStreamCamera.mockResolvedValue({ subscribe: mockSubscribe });
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await flush();
    expect(mockSubscribe).toHaveBeenCalledTimes(1);

    const lateSubscribe = jest.fn();

    await act(async () => resolveFirst({ subscribe: lateSubscribe }));
    expect(lateSubscribe).not.toHaveBeenCalled();
    expect(mockDisconnectCamera).toHaveBeenCalledTimes(1);
  });

  it('does not keep streaming when unmounted before the stream is ready', async () => {
    let resolveStream: (value: unknown) => void = () => {};

    mockStreamCamera.mockReturnValue(new Promise((resolve) => (resolveStream = resolve)));

    const { unmount } = render(<MonitorCamera device={device} />);

    expect(mockStreamCamera).toHaveBeenCalledTimes(1);
    unmount();
    expect(mockDisconnectCamera).toHaveBeenCalledTimes(1);

    mockStreamCamera.mockResolvedValue({ subscribe: mockSubscribe });
    render(<MonitorCamera device={device} />);
    await flush();
    expect(mockSubscribe).toHaveBeenCalledTimes(1);

    await act(async () => resolveStream({ subscribe: mockSubscribe }));
    expect(mockDisconnectCamera).toHaveBeenCalledTimes(1);
    expect(mockSubscribe).toHaveBeenCalledTimes(1);
    expect(mockUnsubscribe).not.toHaveBeenCalled();
  });
});
