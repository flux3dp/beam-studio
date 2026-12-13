import { BEAMY_APP_CODE } from '../bots';

import {
  BeamyRequestError,
  fetchFollowUps,
  fetchHistory,
  getStoredConversation,
  sendFeedback,
  setStoredConversation,
  streamChat,
} from './difyClient';

const mockReadSseStream = jest.fn();

jest.mock('./parseSse', () => ({
  readSseStream: (...args: unknown[]) => mockReadSseStream(...args),
}));

const jsonResponse = (body: unknown, status = 200) => ({
  body: {},
  json: async () => body,
  ok: status >= 200 && status < 300,
  status,
  text: async () => JSON.stringify(body),
});

const storePassport = (passport: string) =>
  window.localStorage.setItem('beamy-chat', JSON.stringify({ conversations: {}, passport }));

describe('difyClient', () => {
  let fetchSpy: jest.Mock;

  beforeEach(() => {
    window.localStorage.clear();
    fetchSpy = jest.fn();
    window.fetch = fetchSpy as unknown as typeof fetch;
    mockReadSseStream.mockReset();
  });

  it('gets a passport once, stores it, and sends it with the app code', async () => {
    fetchSpy
      .mockResolvedValueOnce(jsonResponse({ access_token: 'passport-1' }))
      .mockResolvedValueOnce(jsonResponse({ data: ['A?', '', 3, 'B?'] }))
      .mockResolvedValueOnce(jsonResponse({ data: [] }));

    await expect(fetchFollowUps('m 1')).resolves.toEqual(['A?', 'B?']);
    await fetchHistory('conv-1');

    expect(fetchSpy).toHaveBeenNthCalledWith(1, 'https://udify.app/api/passport', {
      headers: { 'X-App-Code': BEAMY_APP_CODE },
    });
    expect(fetchSpy.mock.calls[1][0]).toBe('https://udify.app/api/messages/m%201/suggested-questions');
    expect(fetchSpy.mock.calls[1][1].headers).toEqual({
      'Content-Type': 'application/json',
      'X-App-Code': BEAMY_APP_CODE,
      'X-App-Passport': 'passport-1',
    });
    expect(fetchSpy.mock.calls[2][0]).toBe('https://udify.app/api/messages?conversation_id=conv-1&limit=20');
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it('gets a new passport once when the stored one is rejected', async () => {
    storePassport('old');
    fetchSpy
      .mockResolvedValueOnce(jsonResponse({ code: 'unauthorized' }, 401))
      .mockResolvedValueOnce(jsonResponse({ access_token: 'new' }))
      .mockResolvedValueOnce(jsonResponse({ result: 'success' }));

    await sendFeedback('msg', 'like');

    expect(fetchSpy.mock.calls[0][1].headers['X-App-Passport']).toBe('old');
    expect(fetchSpy.mock.calls[1][0]).toBe('https://udify.app/api/passport');
    expect(fetchSpy.mock.calls[2][1]).toMatchObject({ body: '{"rating":"like"}', method: 'POST' });
    expect(fetchSpy.mock.calls[2][1].headers['X-App-Passport']).toBe('new');
  });

  it('does not report a missing passport endpoint as a missing conversation', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({}, 404));

    await expect(fetchHistory('saved')).rejects.toMatchObject({ kind: 'unavailable', status: undefined });
  });

  it('reports a server failure as unavailable with its status, and a failed request as a network failure', async () => {
    storePassport('p');
    fetchSpy
      .mockResolvedValueOnce(jsonResponse({ code: 'not_found' }, 404))
      .mockRejectedValueOnce(new TypeError('offline'));

    const notFound = await fetchHistory('gone').catch((error) => error);
    const offline = await fetchHistory('conv').catch((error) => error);

    expect(notFound).toBeInstanceOf(BeamyRequestError);
    expect(notFound).toMatchObject({ kind: 'unavailable', status: 404 });
    expect(offline).toMatchObject({ kind: 'network' });
  });

  it('posts the question with the machine and language inputs and reads the stream', async () => {
    storePassport('p');

    const response = jsonResponse({});

    fetchSpy.mockResolvedValueOnce(response);
    mockReadSseStream.mockResolvedValueOnce(undefined);

    const onEvent = jest.fn();
    const { signal } = new AbortController();

    await streamChat({
      conversationId: 'conv',
      inputs: { language: 'zh-tw', machine: 'beamo II' },
      onEvent,
      query: 'Hi',
      signal,
    });

    const [url, init] = fetchSpy.mock.calls[0];

    expect(url).toBe('https://udify.app/api/chat-messages');
    expect(init.method).toBe('POST');
    expect(init.signal).toBe(signal);
    expect(JSON.parse(init.body)).toEqual({
      conversation_id: 'conv',
      inputs: { language: 'zh-tw', machine: 'beamo II' },
      query: 'Hi',
      response_mode: 'streaming',
    });
    expect(mockReadSseStream).toHaveBeenCalledWith(response.body, onEvent);
  });

  it('turns a broken stream into a network failure, but lets an abort through', async () => {
    storePassport('p');
    fetchSpy.mockResolvedValue(jsonResponse({}));
    mockReadSseStream.mockRejectedValueOnce(new TypeError('network error'));

    const inputs = { language: 'en', machine: 'General' };
    const broken = await streamChat({
      inputs,
      onEvent: jest.fn(),
      query: 'Hi',
      signal: new AbortController().signal,
    }).catch((error) => error);

    expect(broken).toMatchObject({ kind: 'network' });

    const controller = new AbortController();
    const abort = new DOMException('Aborted', 'AbortError');

    controller.abort();
    mockReadSseStream.mockRejectedValueOnce(abort);

    await expect(streamChat({ inputs, onEvent: jest.fn(), query: 'Hi', signal: controller.signal })).rejects.toBe(
      abort,
    );
  });

  it('keeps one conversation per machine and keeps the passport when forgetting one', () => {
    storePassport('p');
    setStoredConversation('beamo II', 'c1');
    setStoredConversation('Ador', 'c2');
    setStoredConversation('beamo II', undefined);

    expect(getStoredConversation('beamo II')).toBeUndefined();
    expect(getStoredConversation('Ador')).toBe('c2');
    expect(JSON.parse(window.localStorage.getItem('beamy-chat') ?? 'null')).toMatchObject({ passport: 'p' });
  });
});
