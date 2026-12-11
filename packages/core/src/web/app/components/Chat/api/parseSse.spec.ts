import { TextEncoder } from 'util';

import type { DifyStreamEvent } from './parseSse';
import { readSseStream } from './parseSse';

const encoder = new TextEncoder();

/** A stream body whose reader hands out the given chunks, then reports the end */
const mockBody = (chunks: Array<string | Uint8Array>, failAfter?: Error) => {
  const queue = chunks.map((chunk) => (typeof chunk === 'string' ? encoder.encode(chunk) : chunk));
  const releaseLock = jest.fn();
  const read = jest.fn(async () => {
    if (queue.length) return { done: false, value: queue.shift() };

    if (failAfter) throw failAfter;

    return { done: true, value: undefined };
  });

  return { body: { getReader: () => ({ read, releaseLock }) } as unknown as ReadableStream<Uint8Array>, releaseLock };
};

const collect = async (chunks: Array<string | Uint8Array>) => {
  const events: DifyStreamEvent[] = [];

  await readSseStream(mockBody(chunks).body, (event) => events.push(event));

  return events;
};

describe('readSseStream', () => {
  it('reports each data payload in order and skips pings', async () => {
    const events = await collect([
      'event: ping\n\n',
      'data: {"event":"message","answer":"Hel"}\n\n',
      'data: {"event":"message","answer":"lo"}\n\ndata: {"event":"message_end"}\n\n',
    ]);

    expect(events).toEqual([
      { answer: 'Hel', event: 'message' },
      { answer: 'lo', event: 'message' },
      { event: 'message_end' },
    ]);
  });

  it('joins events split across chunks, including inside a multi-byte character', async () => {
    const bytes = encoder.encode('data: {"event":"message","answer":"對焦"}\n\n');
    // Split inside the three bytes of 焦
    const cut = bytes.length - 6;
    const events = await collect([bytes.slice(0, cut), bytes.slice(cut)]);

    expect(events).toEqual([{ answer: '對焦', event: 'message' }]);
  });

  it('accepts CRLF line endings and a last event without a blank line', async () => {
    const events = await collect(['data: {"event":"message","answer":"a"}\r\n\r\n', 'data: {"event":"message_end"}']);

    expect(events.map((event) => event.event)).toEqual(['message', 'message_end']);
  });

  it('skips an unreadable payload and payloads without an event name', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const events = await collect(['data: {oops\n\n', 'data: {"answer":"x"}\n\n', 'data: {"event":"message_end"}\n\n']);

    expect(events).toEqual([{ event: 'message_end' }]);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('rejects when reading fails and releases the reader', async () => {
    const { body, releaseLock } = mockBody(['data: {"event":"message","answer":"a"}\n\n'], new Error('aborted'));
    const onEvent = jest.fn();

    await expect(readSseStream(body, onEvent)).rejects.toThrow('aborted');
    expect(onEvent).toHaveBeenCalledTimes(1);
    expect(releaseLock).toHaveBeenCalled();
  });
});
