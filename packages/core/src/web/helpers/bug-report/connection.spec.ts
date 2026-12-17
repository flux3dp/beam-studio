import type { Option } from '@core/interfaces/WebSocket';

const mockClose = jest.fn();
const mockWebsocket = jest.fn();

jest.mock('@core/helpers/rsa-key', () => jest.fn());
jest.mock('@core/helpers/websocket', () => (options: Option) => mockWebsocket(options));

import Control from '@core/helpers/api/control';

beforeEach(() => {
  jest.clearAllMocks();
  mockWebsocket.mockReturnValue({ close: mockClose, send: jest.fn() });
});

it('releases the underlying socket even before a private handshake finishes', async () => {
  const lifetime = new AbortController();
  const control = new Control('selected');
  const pending = control.connect(lifetime.signal);

  mockWebsocket.mock.calls[0][0].onMessage({ status: 'connecting' });
  lifetime.abort();
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  expect(mockClose).toHaveBeenCalledWith(false);
  expect(control.isConnected).toBe(false);
});

it('keeps the interactive transport alive when diagnostics close', async () => {
  const interactiveClose = jest.fn();

  mockWebsocket.mockReturnValueOnce({ close: interactiveClose, send: jest.fn() });

  const interactive = new Control('selected');
  const diagnostics = new Control('selected');
  const lifetime = new AbortController();
  const connected = Promise.all([interactive.connect(), diagnostics.connect(lifetime.signal)]);

  for (const [handlers] of mockWebsocket.mock.calls) handlers.onMessage({ status: 'connected' });
  await connected;
  lifetime.abort();
  expect(mockClose).toHaveBeenCalledWith(false);
  expect(interactiveClose).not.toHaveBeenCalled();
  expect(interactive.isConnected).toBe(true);
});

it('reflects queued work without adding a diagnostics task to the queue', async () => {
  const control = new Control('selected');

  expect(control.hasPendingTasks).toBe(false);

  const task = control.addTask(async () => 1);

  expect(control.hasPendingTasks).toBe(true);
  await task;
  expect(control.hasPendingTasks).toBe(false);
});
