const mockConnectWebSocket = jest.fn().mockImplementation(() => ({ cancel: jest.fn() }));

jest.mock('@core/helpers/sslIpHelper', () => ({
  connectWebSocket: (options: unknown) => mockConnectWebSocket(options),
}));

// only used for the backend error alert; its imports reach the api clients, which open sockets on load
jest.mock('@core/helpers/error-report/consent', () => ({}));

import Websocket from './websocket';

const fakeSocket = () => ({ close: jest.fn(), readyState: WebSocket.OPEN, send: jest.fn() });

describe('websocket close(false)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    localStorage.setItem('port', '8000');
  });

  afterEach(() => {
    jest.useRealTimers();
    localStorage.removeItem('port');
  });

  test('drops a handshake still in progress: nothing queued is sent and no ping follows', () => {
    const ws = Websocket({ method: 'camera-calibration' });
    const { onSettled } = mockConnectWebSocket.mock.calls[0][0];

    ws.send('update_data {}');
    ws.send(new ArrayBuffer(4));
    ws.close(false);
    expect(mockConnectWebSocket.mock.results[0].value.cancel).toHaveBeenCalledTimes(1);

    const socket = fakeSocket();

    onSettled(socket, new Event('open'));
    jest.advanceTimersByTime(2 * 60 * 1000);

    expect(socket.close).toHaveBeenCalledTimes(1);
    expect(socket.send).not.toHaveBeenCalled();
  });

  test('a retry scheduled before permanent close cannot open another connection', () => {
    const ws = Websocket({ method: 'discover' });

    mockConnectWebSocket.mock.calls[0][0].onFailed();
    ws.close(false);
    jest.advanceTimersByTime(2000);

    expect(mockConnectWebSocket).toHaveBeenCalledTimes(1);
  });

  test('still sends what was queued once the handshake ends when left open', () => {
    const ws = Websocket({ method: 'camera-calibration' });
    const { onSettled } = mockConnectWebSocket.mock.calls[0][0];

    const buffer = new ArrayBuffer(4);

    ws.send('update_data {}');
    ws.send(buffer);

    const socket = fakeSocket();

    onSettled(socket, new Event('open'));

    expect(socket.send.mock.calls).toEqual([['update_data {}'], [buffer]]);
    expect(socket.close).not.toHaveBeenCalled();
  });
});

describe('default address', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    localStorage.setItem('host', '192.168.1.23');
    localStorage.setItem('port', '8000');
  });

  afterEach(() => {
    localStorage.clear();
  });

  test("is this tab's: another tab moving the remembered address does not redirect new sockets here", () => {
    Websocket({ method: 'discover' });
    expect(mockConnectWebSocket.mock.calls[0][0]).toMatchObject({ hostname: '192.168.1.23', port: '8000' });

    // another tab switched machine
    const oldValue = localStorage.getItem('host');

    localStorage.setItem('host', '192.168.1.34');
    window.dispatchEvent(
      new StorageEvent('storage', { key: 'host', newValue: '192.168.1.34', oldValue, storageArea: localStorage }),
    );

    Websocket({ method: 'control/uuid' });
    expect(mockConnectWebSocket.mock.calls[1][0]).toMatchObject({ hostname: '192.168.1.23', port: '8000' });

    // a socket naming its own host still goes there
    Websocket({ hostname: '192.168.1.45', method: 'discover' });
    expect(mockConnectWebSocket.mock.calls[2][0]).toMatchObject({ hostname: '192.168.1.45' });
  });
});
