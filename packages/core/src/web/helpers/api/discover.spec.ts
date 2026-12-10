const mockSocket = { close: jest.fn(), currentState: 1, send: jest.fn(), setOnMessage: jest.fn() };
const mockWebsocket = jest.fn((_options: unknown) => mockSocket);

jest.mock('@core/helpers/websocket', () => (options: unknown) => mockWebsocket(options));

const mockIsWeb = jest.fn(() => true);

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());
jest.mock('@core/helpers/smart-upnp', () => ({ clear: jest.fn(), init: jest.fn(), startPoke: jest.fn() }));
jest.mock('@core/helpers/sentry-helper', () => ({ sendDeviceInfo: jest.fn() }));
jest.mock('@core/implementations/network', () => ({ dnsLookUpAll: jest.fn().mockResolvedValue([]) }));
jest.mock('./swiftray-client', () => ({ swiftrayClient: { listDevices: jest.fn().mockResolvedValue({}) } }));

import { discoverManager } from './discover';

describe('discoverManager.reconnect', () => {
  beforeEach(() => {
    mockSocket.close.mockClear();
  });

  test('closes the discover socket of the web app, which opens again at the new default address', () => {
    expect(mockWebsocket).toHaveBeenCalledWith({ method: 'discover' });

    discoverManager.reconnect();

    // closing without "false" keeps auto-reconnect on
    expect(mockSocket.close).toHaveBeenCalledTimes(1);
    expect(mockSocket.close).toHaveBeenCalledWith();
  });

  test('a tab that only listens (desktop slave) has no socket to move', () => {
    discoverManager.setMaster(false);
    mockSocket.close.mockClear();

    discoverManager.reconnect();

    expect(mockSocket.close).not.toHaveBeenCalled();
  });
});
