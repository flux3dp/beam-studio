const mockConnectWebSocket = jest.fn();
const mockCancel = jest.fn();

jest.mock('@core/helpers/sslIpHelper', () => ({
  connectWebSocket: (...args: any[]) => {
    mockConnectWebSocket(...args);

    return { cancel: mockCancel };
  },
}));

import probeMachine from './probeMachine';

const fakeSocket = () => ({ close: jest.fn(), onmessage: null as any, send: jest.fn() });
const message = (data: unknown) => ({ data: JSON.stringify(data) }) as MessageEvent;
const machine = { alive: true, ipaddr: '192.168.1.23', model: 'fbb2', name: 'Classroom B', uuid: 'uuid-b' };

describe('probeMachine', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  test('asks the address itself on a discover socket of its own and reports the machines it names', () => {
    const onDevice = jest.fn();

    probeMachine('192.168.1.23', onDevice);

    expect(mockConnectWebSocket).toHaveBeenCalledWith(
      expect.objectContaining({ hostname: '192.168.1.23', method: 'discover', port: '8000' }),
    );

    const socket = fakeSocket();

    mockConnectWebSocket.mock.calls[0][0].onSettled(socket);
    expect(socket.send).toHaveBeenCalledWith(JSON.stringify({ cmd: 'poke', ipaddr: '192.168.1.23' }));

    socket.onmessage(message(machine));
    // not a machine, and a machine going away
    socket.onmessage(message({ status: 'ok' }));
    socket.onmessage({ data: 'not json' } as MessageEvent);
    socket.onmessage(message({ ...machine, alive: false, uuid: 'uuid-gone' }));

    expect(onDevice).toHaveBeenCalledTimes(1);
    expect(onDevice).toHaveBeenCalledWith(machine);
  });

  test('once closed, nothing more is reported and the socket is closed', () => {
    const onDevice = jest.fn();
    const close = probeMachine('192.168.1.23', onDevice);
    const socket = fakeSocket();

    mockConnectWebSocket.mock.calls[0][0].onSettled(socket);

    const { onmessage } = socket;

    close();
    onmessage(message(machine));

    expect(onDevice).not.toHaveBeenCalled();
    expect(mockCancel).toHaveBeenCalledTimes(1);
    expect(socket.close).toHaveBeenCalledTimes(1);
  });

  test('a connection that arrives after closing is closed at once, unused', () => {
    const close = probeMachine('192.168.1.23', jest.fn());

    close();

    const socket = fakeSocket();

    mockConnectWebSocket.mock.calls[0][0].onSettled(socket);
    expect(socket.send).not.toHaveBeenCalled();
    expect(socket.close).toHaveBeenCalledTimes(1);
  });
});
