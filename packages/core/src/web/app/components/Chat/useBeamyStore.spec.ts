import type { DifyStreamEvent } from './api/parseSse';
import { isBusy, useBeamyStore } from './useBeamyStore';

const mockStreamChat = jest.fn();
const mockFetchBotSettings = jest.fn();
const mockFetchHistory = jest.fn();
const mockFetchFollowUps = jest.fn();
const mockSendFeedback = jest.fn();
const mockStopAnswer = jest.fn();
const mockGetStoredConversation = jest.fn();
const mockSetStoredConversation = jest.fn();

jest.mock('./api/difyClient', () => {
  class BeamyRequestError extends Error {
    kind: string;

    status?: number;

    constructor(message: string, kind: string, status?: number) {
      super(message);
      this.name = 'BeamyRequestError';
      this.kind = kind;
      this.status = status;
    }
  }

  return {
    BeamyRequestError,
    fetchBotSettings: (...args: unknown[]) => mockFetchBotSettings(...args),
    fetchFollowUps: (...args: unknown[]) => mockFetchFollowUps(...args),
    fetchHistory: (...args: unknown[]) => mockFetchHistory(...args),
    getStoredConversation: (...args: unknown[]) => mockGetStoredConversation(...args),
    sendFeedback: (...args: unknown[]) => mockSendFeedback(...args),
    setStoredConversation: (...args: unknown[]) => mockSetStoredConversation(...args),
    stopAnswer: (...args: unknown[]) => mockStopAnswer(...args),
    streamChat: (...args: unknown[]) => mockStreamChat(...args),
  };
});

const { BeamyRequestError } = jest.requireMock('./api/difyClient');

const CODE = 'beamo II';
const base = { conversation_id: 'conv-1', message_id: 'msg-1', task_id: 'task-1' };

/** A streamChat stand-in that replays the given events, then resolves */
const replay =
  (events: Array<Partial<DifyStreamEvent>>) =>
  async ({ onEvent }: { onEvent: (event: DifyStreamEvent) => void }) => {
    events.forEach((event) => onEvent({ ...base, event: 'message', ...event } as DifyStreamEvent));
  };

const session = () => useBeamyStore.getState().sessions[CODE];
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('useBeamyStore', () => {
  let warn: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    useBeamyStore.setState({ sessions: {} });
    mockGetStoredConversation.mockReturnValue(undefined);
    mockFetchBotSettings.mockResolvedValue({ followUps: false });
    mockStopAnswer.mockResolvedValue(undefined);
    warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    warn.mockRestore();
  });

  it('streams an answer into the turn and remembers the conversation', async () => {
    useBeamyStore.getState().open(CODE);
    mockStreamChat.mockImplementation(
      replay([{ answer: 'Use the ' }, { answer: 'focus tool.' }, { event: 'message_end' }]),
    );

    await useBeamyStore.getState().send(CODE, '  How do I focus?  ');

    expect(mockStreamChat).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: undefined,
        inputs: { language: 'en', machine: 'beamo II' },
        query: 'How do I focus?',
      }),
    );
    expect(session().messages).toEqual([
      expect.objectContaining({ answer: 'Use the focus tool.', id: 'msg-1', query: 'How do I focus?', status: 'done' }),
    ]);
    expect(session().conversationId).toBe('conv-1');
    expect(session().taskId).toBeUndefined();
    expect(mockSetStoredConversation).toHaveBeenCalledWith(CODE, 'conv-1');

    mockStreamChat.mockImplementation(replay([{ answer: 'Yes.' }]));
    await useBeamyStore.getState().send(CODE, 'Again?');

    expect(mockStreamChat).toHaveBeenLastCalledWith(expect.objectContaining({ conversationId: 'conv-1' }));
  });

  it('applies message_replace', async () => {
    mockStreamChat.mockImplementation(replay([{ answer: 'draft' }, { answer: 'final', event: 'message_replace' }]));

    await useBeamyStore.getState().send(CODE, 'Q');

    expect(session().messages[0]).toMatchObject({ answer: 'final', status: 'done' });
  });

  it.each([
    ['an error event', [{ answer: '', event: 'error', message: 'boom', status: 500 }]],
    ['a failed workflow', [{ data: { error: '429', status: 'failed' }, event: 'workflow_finished' }]],
    ['an empty answer', [{ event: 'message_end' }]],
  ])('shows Beamy as unavailable after %s', async (_name, events) => {
    mockStreamChat.mockImplementation(replay(events as Array<Partial<DifyStreamEvent>>));

    await useBeamyStore.getState().send(CODE, 'Q');

    expect(session().messages[0]).toMatchObject({ error: 'unavailable', status: 'error' });
  });

  it('shows a network failure and starts a new conversation when the old one is gone', async () => {
    mockStreamChat.mockRejectedValueOnce(new BeamyRequestError('offline', 'network'));
    await useBeamyStore.getState().send(CODE, 'Q1');
    expect(session().messages[0]).toMatchObject({ error: 'network', status: 'error' });

    useBeamyStore.setState({ sessions: { [CODE]: { ...session(), conversationId: 'old' } } });
    mockStreamChat.mockRejectedValueOnce(new BeamyRequestError('gone', 'unavailable', 404));
    await useBeamyStore.getState().retry(CODE, session().messages[0].key);

    expect(session().messages).toHaveLength(1);
    expect(session().messages[0]).toMatchObject({ error: 'unavailable', query: 'Q1', status: 'error' });
    expect(session().conversationId).toBeUndefined();
  });

  it('stops an answer locally and on the server', async () => {
    let finish: () => void = () => {};

    mockStreamChat.mockImplementation(
      ({ onEvent, signal }: { onEvent: (event: DifyStreamEvent) => void; signal: AbortSignal }) =>
        new Promise<void>((_resolve, reject) => {
          onEvent({ ...base, answer: 'Partial', event: 'message' });
          signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
          finish = () => reject(new Error('not aborted'));
        }),
    );

    const pending = useBeamyStore.getState().send(CODE, 'Q');

    expect(isBusy(session())).toBe(true);
    expect(session().taskId).toBe('task-1');

    useBeamyStore.getState().stop(CODE);
    await pending;
    finish();

    expect(mockStopAnswer).toHaveBeenCalledWith('task-1');
    expect(session().messages[0]).toMatchObject({ answer: 'Partial', status: 'stopped' });
    expect(isBusy(session())).toBe(false);
  });

  it('ignores empty questions and questions while an answer is pending', async () => {
    mockStreamChat.mockImplementation(() => new Promise(() => {}));

    await useBeamyStore.getState().send(CODE, '   ');
    useBeamyStore.getState().send(CODE, 'First');
    await useBeamyStore.getState().send(CODE, 'Second');

    expect(mockStreamChat).toHaveBeenCalledTimes(1);
    expect(session().messages).toHaveLength(1);
  });

  it('loads follow-up questions for bots that offer them', async () => {
    mockFetchBotSettings.mockResolvedValue({ followUps: true });
    mockFetchFollowUps.mockResolvedValue(['A?', 'B?', 'C?', 'D?']);
    useBeamyStore.getState().open(CODE);
    await flush();
    mockStreamChat.mockImplementation(replay([{ answer: 'Answer' }]));

    await useBeamyStore.getState().send(CODE, 'Q');

    expect(mockFetchFollowUps).toHaveBeenCalledWith('msg-1');
    expect(session().followUps).toEqual(['A?', 'B?', 'C?']);

    // A new question clears them
    mockStreamChat.mockImplementation(() => new Promise(() => {}));
    useBeamyStore.getState().send(CODE, 'Next');
    expect(session().followUps).toEqual([]);
  });

  it('restores the stored conversation when opened', async () => {
    mockGetStoredConversation.mockReturnValue('conv-9');
    mockFetchHistory.mockResolvedValue([
      { answer: 'A1', feedback: { rating: 'like' }, id: 'm1', query: 'Q1', status: 'normal' },
      { answer: '', error: 'Run failed', feedback: null, id: 'm2', query: 'Q2', status: 'error' },
    ]);

    useBeamyStore.getState().open(CODE);
    expect(session().history).toBe('loading');
    await flush();

    expect(mockFetchHistory).toHaveBeenCalledWith('conv-9');
    expect(session().history).toBe('done');
    expect(session().conversationId).toBe('conv-9');
    expect(session().messages).toEqual([
      expect.objectContaining({ answer: 'A1', feedback: 'like', id: 'm1', query: 'Q1', status: 'done' }),
      expect.objectContaining({ error: 'unavailable', id: 'm2', query: 'Q2', status: 'error' }),
    ]);

    // Opening again keeps the session as it is
    useBeamyStore.getState().open(CODE);
    expect(mockFetchHistory).toHaveBeenCalledTimes(1);
  });

  it.each([401, 404])('forgets a conversation after a final HTTP %i', async (status) => {
    mockGetStoredConversation.mockReturnValue('gone');
    mockFetchHistory.mockRejectedValueOnce(new BeamyRequestError('gone', 'unavailable', status));
    useBeamyStore.getState().open(CODE);
    await flush();

    expect(session()).toMatchObject({ conversationId: undefined, history: 'done', messages: [] });
    expect(mockSetStoredConversation).toHaveBeenCalledWith(CODE, undefined);
  });

  it('keeps a conversation after a network failure', async () => {
    mockGetStoredConversation.mockReturnValue('later');
    mockFetchHistory.mockRejectedValueOnce(new BeamyRequestError('offline', 'network'));
    useBeamyStore.getState().open(CODE);
    await flush();

    expect(session()).toMatchObject({ conversationId: 'later', history: 'failed' });
  });

  it.each([429, 503])('retains the link after HTTP %i and restores it on retry', async (status) => {
    mockGetStoredConversation.mockReturnValue('saved');
    mockFetchHistory.mockRejectedValueOnce(new BeamyRequestError('later', 'unavailable', status));
    useBeamyStore.getState().open(CODE);
    await flush();

    expect(session()).toMatchObject({ conversationId: 'saved', history: 'failed' });
    expect(mockSetStoredConversation).not.toHaveBeenCalled();
    await useBeamyStore.getState().send(CODE, 'Hidden history');
    expect(mockStreamChat).not.toHaveBeenCalled();

    mockFetchHistory.mockResolvedValueOnce([{ answer: 'A', id: 'm', query: 'Q' }]);
    useBeamyStore.getState().open(CODE);
    await flush();
    expect(mockFetchHistory).toHaveBeenLastCalledWith('saved');
    expect(session().messages[0].answer).toBe('A');
  });

  it('ignores history that arrives after starting a new conversation', async () => {
    mockGetStoredConversation.mockReturnValue('old');
    mockFetchHistory.mockResolvedValueOnce([{ answer: 'Old', id: 'm', query: 'Q' }]);
    useBeamyStore.getState().open(CODE);
    useBeamyStore.getState().newChat(CODE);
    await flush();

    expect(session()).toMatchObject({ conversationId: undefined, history: 'done', messages: [] });
  });

  it('guards both send and retry while offline', async () => {
    mockStreamChat.mockRejectedValueOnce(new BeamyRequestError('offline', 'network'));
    await useBeamyStore.getState().send(CODE, 'Q');

    const online = jest.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);

    try {
      await useBeamyStore.getState().send(CODE, 'Another question');
      await useBeamyStore.getState().retry(CODE, session().messages[0].key);
      expect(mockStreamChat).toHaveBeenCalledTimes(1);
      expect(session().messages[0].status).toBe('error');
    } finally {
      online.mockRestore();
    }
  });

  it('rates an answer and reverts the rating when saving fails', async () => {
    mockStreamChat.mockImplementation(replay([{ answer: 'A' }]));
    await useBeamyStore.getState().send(CODE, 'Q');

    const { key } = session().messages[0];

    mockSendFeedback.mockResolvedValueOnce(undefined);
    await useBeamyStore.getState().rate(CODE, key, 'like');
    expect(mockSendFeedback).toHaveBeenCalledWith('msg-1', 'like');
    expect(session().messages[0].feedback).toBe('like');

    mockSendFeedback.mockRejectedValueOnce(new Error('nope'));
    await useBeamyStore.getState().rate(CODE, key, 'dislike');
    expect(session().messages[0].feedback).toBe('like');
  });

  it('starts a new chat, stopping a pending answer first', async () => {
    mockStreamChat.mockImplementation(
      ({ onEvent, signal }: { onEvent: (event: DifyStreamEvent) => void; signal: AbortSignal }) =>
        new Promise<void>((_resolve, reject) => {
          onEvent({ ...base, answer: 'x', event: 'message' });
          signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        }),
    );

    const pending = useBeamyStore.getState().send(CODE, 'Q');

    useBeamyStore.getState().newChat(CODE);
    await pending;

    expect(mockStopAnswer).toHaveBeenCalledWith('task-1');
    expect(session()).toMatchObject({ conversationId: undefined, followUps: [], messages: [] });
    expect(mockSetStoredConversation).toHaveBeenLastCalledWith(CODE, undefined);
  });
});
