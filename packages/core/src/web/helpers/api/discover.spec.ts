import type { ConnectWebSocketOptions } from '@core/helpers/sslIpHelper';
import { restoreWebBackend, snapshotWebBackend, switchWebBackend } from '@core/helpers/webBackendEndpoint';

const mockConnectWebSocket = jest.fn((_options: ConnectWebSocketOptions) => ({ cancel: jest.fn() }));

// Keep the real wrapper and its send queue. Control when the handshake for each backend finishes.
jest.mock('@core/helpers/sslIpHelper', () => ({
  connectWebSocket: (options: ConnectWebSocketOptions) => mockConnectWebSocket(options),
}));
jest.mock('@core/helpers/error-report/consent', () => ({}));
jest.mock('@core/helpers/is-web', () => () => true);
jest.mock('@core/helpers/smart-upnp', () => ({ clear: jest.fn(), init: jest.fn(), startPoke: jest.fn() }));
jest.mock('@core/helpers/sentry-helper', () => ({ sendDeviceInfo: jest.fn() }));
jest.mock('@core/implementations/network', () => ({ dnsLookUpAll: jest.fn().mockResolvedValue([]) }));
jest.mock('./swiftray-client', () => ({ swiftrayClient: { listDevices: jest.fn().mockResolvedValue({}) } }));

import { discoverManager } from './discover';

const first = { host: '192.168.1.23', port: '8000' };
const second = { host: '192.168.1.34', port: '8000' };

const settle = (index: number) => {
  const socket = {
    close: jest.fn(),
    onclose: jest.fn(),
    onmessage: jest.fn(),
    readyState: WebSocket.OPEN as number,
    send: jest.fn(),
  };

  mockConnectWebSocket.mock.calls[index][0].onSettled(socket as unknown as WebSocket, new Event('open'));

  return socket;
};

describe('discoverManager.reconnect', () => {
  beforeEach(() => {
    discoverManager.setMaster(false);
    jest.useFakeTimers();
    mockConnectWebSocket.mockClear();
    restoreWebBackend({ pinned: null, remembered: first });
    discoverManager.setMaster(true);
  });

  afterEach(() => {
    discoverManager.setMaster(false);
    jest.useRealTimers();
    restoreWebBackend({ pinned: null, remembered: { host: null, port: null } });
  });

  test('switching during a handshake sends only the new probes to the new backend', () => {
    discoverManager.poke(first.host);
    switchWebBackend(second);
    discoverManager.reconnect();
    discoverManager.poke(second.host);

    const stale = settle(0);

    expect(stale.send).not.toHaveBeenCalled();
    expect(stale.close).toHaveBeenCalledTimes(1);
    expect(mockConnectWebSocket.mock.results[0].value.cancel).toHaveBeenCalledTimes(1);
    expect(mockConnectWebSocket.mock.calls[1][0]).toMatchObject({
      hostname: second.host,
      method: 'discover',
      port: second.port,
    });

    const current = settle(1);

    expect(current.send.mock.calls).toEqual(
      ['poke', 'testtcp', 'poketcp'].map((cmd) => [JSON.stringify({ cmd, ipaddr: second.host })]),
    );
    current.onmessage({ data: JSON.stringify({ alive: true, ipaddr: second.host, name: 'B', uuid: 'b' }) });
    expect(discoverManager.getLatestDeviceInfo('b')?.ipaddr).toBe(second.host);
  });

  test('rolling back a pending switch discards its queue and ignores late replies from the old socket', () => {
    const previous = snapshotWebBackend();
    const original = settle(0);

    switchWebBackend(second);
    discoverManager.reconnect();
    discoverManager.poke(second.host);
    expect(original.close).toHaveBeenCalledTimes(1);
    restoreWebBackend(previous);
    discoverManager.reconnect();
    discoverManager.poke(first.host, { withTcp: false });

    expect(mockConnectWebSocket.mock.calls.map(([opts]) => opts.hostname)).toEqual([
      first.host,
      second.host,
      first.host,
    ]);

    const restored = settle(2);
    const abandoned = settle(1);

    expect(abandoned.close).toHaveBeenCalledTimes(1);
    expect(abandoned.send).not.toHaveBeenCalled();
    expect(restored.send.mock.calls).toEqual([[JSON.stringify({ cmd: 'poke', ipaddr: first.host })]]);
    original.onmessage({ data: JSON.stringify({ alive: true, ipaddr: first.host, name: 'Old', uuid: 'old' }) });
    expect(discoverManager.getLatestDeviceInfo('old')).toBeNull();
    expect(discoverManager.checkConnection()).toBe(true);
  });

  test('a normal disconnect still reconnects and delivers probes queued for the same backend', () => {
    const socket = settle(0);

    socket.readyState = WebSocket.CLOSED;
    socket.onclose(new CloseEvent('close'));
    discoverManager.poke(first.host, { withTcp: false });

    expect(mockConnectWebSocket.mock.calls[1][0].hostname).toBe(first.host);
    expect(settle(1).send.mock.calls).toEqual([[JSON.stringify({ cmd: 'poke', ipaddr: first.host })]]);
  });

  test('a tab that only listens (desktop slave) does not reconnect after giving up discovery', () => {
    discoverManager.setMaster(false);
    discoverManager.reconnect();

    expect(mockConnectWebSocket.mock.results[0].value.cancel).toHaveBeenCalledTimes(1);
    expect(mockConnectWebSocket).toHaveBeenCalledTimes(1);
  });
});
