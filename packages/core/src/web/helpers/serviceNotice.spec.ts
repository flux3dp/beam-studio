import alertCaller from '@core/app/actions/alert-caller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import { BackendEvents } from '@core/app/constants/ipcEvents';
import { SWIFTRAY_PORT } from '@core/app/constants/swiftray-constants';
import { SwiftrayClient } from '@core/helpers/api/swiftray-client';
import { withErrorReportConsent } from '@core/helpers/error-report/consent';
import isWeb from '@core/helpers/is-web';
import communicator from '@core/implementations/communicator';

import Websocket, { updateGhostStatus } from './websocket';

const mockConnect = jest.fn();
const mockDevice = jest.fn();
const mockSelect = jest.fn();

jest.mock('@core/helpers/sslIpHelper', () => ({ connectWebSocket: (options: unknown) => mockConnect(options) }));
jest.mock('@core/helpers/error-report/consent', () => ({ withErrorReportConsent: jest.fn((alert) => alert) }));
jest.mock('@core/helpers/is-web', () => jest.fn(() => true));
jest.mock('@core/helpers/is-dev', () => () => false);
jest.mock('@core/helpers/getOS', () => ({ getOS: () => 'MacOS' }));
jest.mock('@core/helpers/device-master', () => ({ select: () => mockSelect() }));
jest.mock('@core/helpers/logger', () => () => ({ append: jest.fn() }));
jest.mock('@core/helpers/layer/layer-config-helper', () => ({}));
jest.mock('@core/helpers/version-checker', () => () => ({ meetRequirement: () => true }));
jest.mock('@core/app/actions/alert-caller', () => ({ popById: jest.fn(), popUp: jest.fn() }));
jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { closeMessage: jest.fn(), openMessage: jest.fn() },
  MessageLevel: { ERROR: 2, INFO: 3, SUCCESS: 1, WARNING: 4 },
}));
jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  getSelectedDevice: () => mockDevice(),
}));
jest.mock('@core/app/svgedit/workarea', () => ({}));
jest.mock('@core/app/constants/workarea-constants', () => ({ getWorkarea: () => ({ height: 210, width: 300 }) }));
jest.mock('@core/implementations/communicator', () => ({ invoke: jest.fn(), send: jest.fn() }));

const originalSocket = window.WebSocket;
const localUrl = `ws://localhost:${SWIFTRAY_PORT}`;
let current: FakeSocket;

class FakeSocket {
  static OPEN = 1;
  static CLOSED = 3;
  readyState = 0;
  onopen!: () => Promise<void>;
  onclose!: () => void;
  send = jest.fn();

  constructor() {
    current = this;
  }

  async open() {
    this.readyState = FakeSocket.OPEN;
    await this.onopen();
  }

  async disconnect() {
    this.readyState = FakeSocket.CLOSED;
    this.onclose();
    await Promise.resolve();
  }
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.mocked(isWeb).mockReturnValue(false);
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(SwiftrayClient.prototype, 'getSystemInfo').mockResolvedValue({ success: true });
  window.WebSocket = FakeSocket as unknown as typeof WebSocket;
});

afterEach(() => {
  window.WebSocket = originalSocket;
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('distinguishes slow FLUXGhost startup, #802 and runtime loss without replay or repeated consent', () => {
  const ws = Websocket({ method: 'test' });

  jest.advanceTimersByTime(120_000);
  expect(alertCaller.popUp).not.toHaveBeenCalled();
  expect(MessageCaller.openMessage).not.toHaveBeenCalled();

  window.FLUX.backendFailed = true;
  updateGhostStatus(false, 'missing');
  jest.advanceTimersByTime(6000);
  expect(withErrorReportConsent).toHaveBeenCalledTimes(1);
  expect(withErrorReportConsent).toHaveBeenCalledWith(
    expect.objectContaining({
      id: 'backend-error',
      message: expect.stringMatching(/#802 .*FLUXGhost.*startup.*reinstall/),
    }),
    { device: null, errorCode: '#802' },
  );

  window.FLUX.ghostPort = 4321;
  window.FLUX.backendFailed = false;
  updateGhostStatus(true);
  jest.advanceTimersByTime(1500);

  const first: { onclose: jest.Mock; readyState: WebSocket['readyState']; send: jest.Mock } = {
    onclose: jest.fn(),
    readyState: WebSocket.OPEN,
    send: jest.fn(),
  };

  mockConnect.mock.calls[0][0].onSettled(first, {});
  expect(alertCaller.popById).toHaveBeenLastCalledWith('backend-error');
  expect(MessageCaller.closeMessage).toHaveBeenCalledWith('backend-error-hint');
  ws.send('one');
  expect(first.send).toHaveBeenCalledTimes(1);
  updateGhostStatus(false);
  expect(MessageCaller.openMessage).toHaveBeenLastCalledWith(
    expect.objectContaining({
      content: expect.stringMatching(/Lost connection to FLUXGhost/),
      key: 'backend-error-hint',
    }),
  );
  first.readyState = WebSocket.CLOSED;
  first.onclose({});
  updateGhostStatus(true);

  const second = { readyState: WebSocket.OPEN, send: jest.fn() };

  mockConnect.mock.calls[1][0].onSettled(second, {});
  expect(second.send).not.toHaveBeenCalled();
  expect(withErrorReportConsent).toHaveBeenCalledTimes(1);
  expect(MessageCaller.openMessage).toHaveBeenLastCalledWith(
    expect.objectContaining({
      content: expect.stringMatching(/FLUXGhost reconnected.*Check/),
      level: MessageLevel.SUCCESS,
    }),
  );
});

it('shows a Swiftray failure only on evidence and removes the hint on first connection', async () => {
  const client = new SwiftrayClient(localUrl);

  jest.mocked(communicator.invoke).mockResolvedValue(undefined);
  await current.disconnect();
  jest.advanceTimersByTime(5000);
  await current.disconnect();
  expect(MessageCaller.openMessage).not.toHaveBeenCalled();
  await expect(client.action('/test', 'send')).rejects.toThrow('disconnected');
  expect(MessageCaller.openMessage).toHaveBeenLastCalledWith(
    expect.objectContaining({
      content: expect.stringContaining('Still connecting to Swiftray'),
      level: MessageLevel.INFO,
    }),
  );

  jest.mocked(communicator.invoke).mockResolvedValue('permission');
  jest.advanceTimersByTime(5000);
  await current.disconnect();
  expect(MessageCaller.openMessage).toHaveBeenLastCalledWith(
    expect.objectContaining({
      content: expect.stringMatching(/Swiftray.*startup.*Access denied/),
      key: 'swiftray-error-hint',
    }),
  );
  expect(withErrorReportConsent).not.toHaveBeenCalled();
  jest.advanceTimersByTime(5000);
  await current.open();
  expect(communicator.send).toHaveBeenCalledWith(BackendEvents.SwiftrayReady);
  expect(MessageCaller.closeMessage).toHaveBeenCalledWith('swiftray-error-hint');
  expect(current.send).not.toHaveBeenCalled();
});

it('rejects the interrupted operation and reconnects Swiftray without resending it', async () => {
  const client = new SwiftrayClient(localUrl);

  await current.open();

  const action = client.action('/test', 'send');

  expect(current.send).toHaveBeenCalledTimes(1);
  await current.disconnect();
  await expect(action).rejects.toThrow('disconnected');
  expect(MessageCaller.openMessage).toHaveBeenCalledWith(
    expect.objectContaining({
      content: expect.stringMatching(/Lost connection to Swiftray/),
      key: 'swiftray-error-hint',
    }),
  );
  jest.advanceTimersByTime(5000);
  await current.open();
  expect(current.send).not.toHaveBeenCalled();
  expect(MessageCaller.openMessage).toHaveBeenLastCalledWith(
    expect.objectContaining({
      content: expect.stringMatching(/Swiftray reconnected.*Check/),
      level: MessageLevel.SUCCESS,
    }),
  );
});

it('never assigns a local failure to a remote Swiftray host', async () => {
  new SwiftrayClient('ws://remote:6611');
  await current.disconnect();
  jest.advanceTimersByTime(5000);
  await current.disconnect();
  expect(communicator.invoke).not.toHaveBeenCalled();
  expect(MessageCaller.openMessage).not.toHaveBeenCalled();
});

it('ignores a delayed failure code from an earlier socket once Swiftray is connected', async () => {
  let finish!: (reason: string) => void;

  jest.mocked(communicator.invoke).mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  new SwiftrayClient(localUrl);
  await current.disconnect();
  jest.advanceTimersByTime(5000);
  await current.disconnect();
  jest.advanceTimersByTime(5000);
  await current.open();
  finish('missing');
  await Promise.resolve();
  expect(MessageCaller.openMessage).not.toHaveBeenCalled();
});

it.each([
  ['fpm1', 'Promark'],
  ['fbg1', 'BeamGo'],
])('does not treat a restored Swiftray socket as confirmation from %s', async (model, name) => {
  const client = new SwiftrayClient(localUrl);
  const onReconnect = jest.fn();

  client.on('reconnected', onReconnect);
  mockDevice.mockReturnValue({ model });
  mockSelect.mockRejectedValueOnce(new Error('connection lost'));
  await current.open();
  await current.disconnect();
  jest.advanceTimersByTime(5000);
  await current.open();
  await Promise.resolve();
  expect(onReconnect).toHaveBeenCalledWith(false);
  expect(MessageCaller.openMessage).toHaveBeenLastCalledWith(
    expect.objectContaining({
      content: expect.stringMatching(new RegExp(name + '.*unconfirmed.*Swiftray reconnected')),
      level: MessageLevel.WARNING,
    }),
  );
});

it('keeps the interruption visible if Swiftray drops during Promark selection', async () => {
  let finish!: (result: { success: boolean }) => void;
  const client = new SwiftrayClient(localUrl);
  const onReconnect = jest.fn();

  client.on('reconnected', onReconnect);
  mockDevice.mockReturnValue({ model: 'fpm1' });
  mockSelect.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  await current.open();
  await current.disconnect();
  jest.advanceTimersByTime(5000);
  await current.open();
  await current.disconnect();
  finish({ success: true });
  await Promise.resolve();
  expect(mockSelect).toHaveBeenCalledTimes(1);
  expect(onReconnect).not.toHaveBeenCalled();
  expect(MessageCaller.openMessage).toHaveBeenCalledTimes(2);
  expect(MessageCaller.openMessage).toHaveBeenLastCalledWith(
    expect.objectContaining({ key: 'swiftray-error-hint', level: MessageLevel.ERROR }),
  );
});
