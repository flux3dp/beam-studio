import { EventEmitter } from 'events';

import { BackendEvents } from '@core/app/constants/ipcEvents';

import BackendManager from './backend-manager';

const mockSpawn = jest.fn();
const mockHandlers = new Map<string, () => unknown>();

jest.mock('child_process', () => ({ spawn: (...args: unknown[]) => mockSpawn(...args) }));
jest.mock('electron', () => ({
  ipcMain: {
    handle: (name: string, handler: () => unknown) => mockHandlers.set(name, handler),
    on: (name: string, handler: () => unknown) => mockHandlers.set(name, handler),
  },
}));
jest.mock('./helpers/swiftrayProcess', () => ({
  getSwiftrayPaths: () => ({ dir: '/private', exec: 'Swiftray' }),
  killStaleSwiftray: jest.fn(),
}));

const processStub = () => Object.assign(new EventEmitter(), { kill: jest.fn(), stdout: new EventEmitter() });
const onStopped = jest.fn();
const getFailure = () => mockHandlers.get(BackendEvents.GetSwiftrayFailure)!();
let manager: BackendManager;

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockSpawn.mockReset().mockImplementation(processStub);
  onStopped.mockClear();
  manager = new BackendManager({ location: '/private/ghost', on_stopped: onStopped });
});

afterEach(() => {
  manager.stop();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it.each([
  ['ENOENT', 'missing'],
  ['EACCES', 'permission'],
  ['EPERM', 'permission'],
  ['UNKNOWN', 'unknown'],
])('forwards only the reason for %s and preserves independent retry policies', (code, reason) => {
  const error = Object.assign(new Error('secret path'), { code });

  mockSpawn.mockImplementationOnce(() => {
    throw error;
  });
  manager.start();
  expect(onStopped).toHaveBeenCalledWith({ failedToStart: true, reason });
  expect(getFailure()).toBeUndefined();

  manager.startSwiftray();
  mockSpawn.mock.results[1].value.emit('error', error);
  expect(getFailure()).toBe(reason);
  expect(onStopped).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(2500);
  expect(mockSpawn).toHaveBeenCalledTimes(3);
  expect(mockSpawn.mock.calls[2][0]).toBe('/private/ghost');
});

it('waits quietly through a slow start, counts consecutive exits and resets each service on readiness', () => {
  manager.start();
  manager.startSwiftray();
  jest.advanceTimersByTime(120_000);
  expect(onStopped).not.toHaveBeenCalled();
  expect(getFailure()).toBeUndefined();

  for (let attempt = 0; attempt < 3; attempt += 1) {
    mockSpawn.mock.results[2 * attempt].value.emit('exit');
    expect(onStopped).toHaveBeenLastCalledWith({
      failedToStart: attempt === 2,
      reason: attempt === 2 ? 'repeated' : undefined,
    });
    expect(getFailure()).toBeUndefined();
    mockSpawn.mock.results[2 * attempt + 1].value.emit('exit');
    expect(getFailure()).toBe(attempt === 2 ? 'repeated' : undefined);
    jest.advanceTimersByTime(2500);
  }

  const ghost = mockSpawn.mock.results[6].value;

  ghost.stdout.emit('data', '{"type":"ready","port":1234}');
  ghost.emit('exit');
  expect(onStopped).toHaveBeenLastCalledWith({ failedToStart: false });
  expect(getFailure()).toBe('repeated');
  mockHandlers.get(BackendEvents.SwiftrayReady)!();
  mockSpawn.mock.results[7].value.emit('exit');
  expect(getFailure()).toBeUndefined();
});

it('does not broadcast a deliberate shutdown as a service interruption', () => {
  manager.start();
  manager.stop();
  mockSpawn.mock.results[0].value.emit('exit');
  expect(onStopped).not.toHaveBeenCalled();
});
