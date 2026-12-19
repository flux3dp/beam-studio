import { EventEmitter } from 'events';
import path from 'path';

import { BackendEvents } from '@core/app/constants/ipcEvents';

import BackendManager from './backend-manager';

const mockSpawn = jest.fn();
const mockHandlers = new Map<string, () => unknown>();
const mockGetSwiftrayPaths = jest.fn();
const mockIsExternalSwiftray = jest.fn();
const mockKillStaleSwiftray = jest.fn();

jest.mock('child_process', () => ({ spawn: (...args: unknown[]) => mockSpawn(...args) }));
jest.mock('electron', () => ({
  ipcMain: {
    handle: (name: string, handler: () => unknown) => mockHandlers.set(name, handler),
    on: (name: string, handler: () => unknown) => mockHandlers.set(name, handler),
  },
}));
jest.mock('./helpers/swiftrayProcess', () => ({
  getSwiftrayPaths: (location?: string) => mockGetSwiftrayPaths(location),
  isExternalSwiftray: () => mockIsExternalSwiftray(),
  killStaleSwiftray: () => mockKillStaleSwiftray(),
}));

const processStub = () => Object.assign(new EventEmitter(), { kill: jest.fn(), stdout: new EventEmitter() });
const onStopped = jest.fn();
const getFailure = () => mockHandlers.get(BackendEvents.GetSwiftrayFailure)!();
let manager: BackendManager;

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockSpawn.mockReset().mockImplementation(processStub);
  mockGetSwiftrayPaths.mockReturnValue({ dir: '/private', exec: 'Swiftray' });
  mockIsExternalSwiftray.mockReturnValue(false);
  manager = new BackendManager({ location: '/private/ghost', on_stopped: onStopped });
});

afterEach(() => {
  manager.stop();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('reports a missing local executable without silently switching to the bundled backend', () => {
  const fluxghost = path.resolve('local build', 'flux_api');

  manager = new BackendManager({ devPaths: { fluxghost }, location: '/private/ghost', on_stopped: onStopped });
  manager.start();
  mockSpawn.mock.results[0].value.emit('error', { code: 'ENOENT' });
  jest.advanceTimersByTime(2500);
  expect(onStopped).toHaveBeenCalledWith({ failedToStart: true, reason: 'missing' });
  expect(mockSpawn.mock.calls.map(([command]) => command)).toEqual([fluxghost, fluxghost]);
});

it('launches the local Python script with the original arguments on start and recovery', () => {
  const cwd = path.resolve('local checkout');
  const script = path.join(cwd, 'ghost.py');
  const python = path.join(cwd, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');

  manager = new BackendManager({
    debug: true,
    devPaths: { fluxghost: script },
    location: '/private/ghost',
    trace_pid: 1024,
  });
  manager.start();
  mockSpawn.mock.results[0].value.emit('exit');
  jest.advanceTimersByTime(2500);

  const args = [script, '--port', '0', '--debug', '--trace-pid', '1024'];

  expect(mockSpawn).toHaveBeenCalledTimes(2);
  expect(mockSpawn).toHaveBeenNthCalledWith(1, python, args, { cwd, env: expect.any(Object) });
  expect(mockSpawn.mock.calls[1]).toEqual(mockSpawn.mock.calls[0]);
});

it('uses the same Swiftray override for detection and daemon startup, leaving FLUXGhost alone', () => {
  const swiftray = path.resolve('local build', 'Swiftray');
  const dir = path.dirname(swiftray);

  mockGetSwiftrayPaths.mockReturnValue({ dir, exec: 'Swiftray' });
  manager = new BackendManager({ devPaths: { swiftray }, location: '/private/ghost' });
  manager.start();
  manager.checkSwiftrayExists();
  manager.startSwiftray();
  expect(mockGetSwiftrayPaths.mock.calls).toEqual([[swiftray], [swiftray]]);
  expect(mockSpawn).toHaveBeenNthCalledWith(1, path.resolve('/private/ghost'), ['--port', '0'], {
    cwd: path.resolve('/private'),
  });
  expect(mockSpawn).toHaveBeenNthCalledWith(2, swiftray, ['--daemon'], { cwd: dir });
});

it('never starts or sweeps an externally managed daemon even with a configured path', () => {
  mockIsExternalSwiftray.mockReturnValue(true);
  manager = new BackendManager({ devPaths: { swiftray: '/local/Swiftray' }, location: '/private/ghost' });
  manager.start();
  expect(manager.checkSwiftrayExists()).toBe(true);
  manager.startSwiftray();
  manager.stop();
  expect(mockSpawn).toHaveBeenCalledTimes(1);
  expect(mockKillStaleSwiftray).not.toHaveBeenCalled();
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
