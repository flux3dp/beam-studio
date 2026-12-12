import Websocket from '@core/helpers/websocket';
import type { Option, WrappedWebSocket } from '@core/interfaces/WebSocket';

import { convertPdfToSvg } from './pdfToSvg';

jest.mock('@core/helpers/websocket', () => jest.fn());

const input = (size: number) =>
  Object.assign(new File([], 'art.pdf'), { arrayBuffer: async () => new ArrayBuffer(size) });
const sockets: Array<{ close: jest.Mock; options: Option; send: jest.Mock }> = [];
const launched = async () => {
  // Wait for the asynchronous file read before emulating server frames.
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
};

describe('FLUXGhost PDF conversion', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    sockets.length = 0;
    jest.mocked(Websocket).mockImplementation((options) => {
      const socket = { close: jest.fn(), options, send: jest.fn() };

      sockets.push(socket);

      return socket as unknown as WrappedWebSocket;
    });
  });

  afterEach(() => {
    for (const { close } of sockets) expect(close).toHaveBeenCalledWith(false);

    expect(jest.getTimerCount()).toBe(0);
    jest.useRealTimers();
  });

  it('keeps simultaneous commands independent, including replies in reverse order', async () => {
    const a = convertPdfToSvg(input(3));
    const b = convertPdfToSvg(input(7));

    await launched();

    const [first, second] = sockets;
    const firstResult = new Blob(['<svg/>']);
    const secondResult = new Blob(['<svg><path/></svg>']);

    expect(first.options.method).toBe('utils');
    expect(first.send).toHaveBeenCalledWith('pdf2svg 3');
    expect(second.send).toHaveBeenCalledWith('pdf2svg 7');
    second.options.onMessage!({ status: 'continue' });
    expect(second.send.mock.calls[1][0].byteLength).toBe(7);
    expect(first.send).toHaveBeenCalledTimes(1);
    second.options.onMessage!(secondResult);
    first.options.onMessage!({ status: 'continue' });
    first.options.onMessage!(firstResult);
    await expect(a).resolves.toBe(firstResult);
    await expect(b).resolves.toBe(secondResult);
  });

  it.each([
    ['onError', { error: ["[Errno 2] No such file or directory: 'pdf2svg'"] }, 'No such file'],
    ['onError', { info: 'invalid input' }, 'invalid input'],
    ['onFatal', { error: 'connection failed' }, 'connection failed'],
    ['onMessage', { message: 'invalid PDF', status: 'fail' }, 'invalid PDF'],
    ['onMessage', new Blob(), 'pdf2svg'],
    ['onClose', {}, 'FLUXGhost'],
  ] as const)('finishes and reports %s without an undefined reason', async (event, reply, message) => {
    const promise = convertPdfToSvg(input(8));

    await launched();
    sockets[0].options[event]!(reply);
    await expect(promise).rejects.toThrow(message);
  });

  it('closes a stalled conversion without waiting for a new file', async () => {
    const promise = convertPdfToSvg(input(12));

    await launched();
    jest.advanceTimersByTime(120_000);
    await expect(promise).rejects.toThrow('timeout');
  });
});
