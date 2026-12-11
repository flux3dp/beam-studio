import { match, P } from 'ts-pattern';
import { create } from 'zustand';

import type { BeamyFailure, BeamyRating } from './api/difyClient';
import {
  BeamyRequestError,
  fetchBotSettings,
  fetchFollowUps,
  fetchHistory,
  getStoredSession,
  sendFeedback,
  stopAnswer,
  streamChat,
  updateStoredSession,
} from './api/difyClient';
import type { DifyStreamEvent } from './api/parseSse';

export type BeamyMessageStatus = 'done' | 'error' | 'pending' | 'stopped' | 'streaming';

export interface BeamyMessage {
  answer: string;
  error?: BeamyFailure;
  feedback?: BeamyRating | null;
  /** Dify message id once the answer has one; null before */
  id: null | string;
  /** Stable React key for the turn */
  key: string;
  query: string;
  status: BeamyMessageStatus;
}

export interface BeamySession {
  conversationId?: string;
  followUps: string[];
  followUpsEnabled: boolean;
  history: 'done' | 'loading';
  messages: BeamyMessage[];
  taskId?: string;
}

interface BeamyState {
  newChat: (code: string) => void;
  /** Creates the bot's session on first use and restores its last conversation */
  open: (code: string) => void;
  rate: (code: string, key: string, rating: BeamyRating | null) => Promise<void>;
  retry: (code: string, key: string) => Promise<void>;
  send: (code: string, query: string) => Promise<void>;
  sessions: Record<string, BeamySession>;
  stop: (code: string) => void;
}

const emptySession = (): BeamySession => ({ followUps: [], followUpsEnabled: false, history: 'done', messages: [] });

let keySeed = 0;
const nextKey = () => {
  keySeed += 1;

  return `beamy-${keySeed}`;
};

/** In-flight answers by bot code; kept out of the store because they are not state to render */
const controllers = new Map<string, AbortController>();

const logFailure = (context: string, error: unknown) => console.warn(`Beamy: ${context}`, error);

export const isBusy = (session?: BeamySession): boolean => {
  const last = session?.messages.at(-1);

  return last?.status === 'pending' || last?.status === 'streaming';
};

export const useBeamyStore = create<BeamyState>((set, get) => {
  const patchSession = (code: string, patch: (session: BeamySession) => Partial<BeamySession>) =>
    set((state) => {
      const session = state.sessions[code] ?? emptySession();

      return { sessions: { ...state.sessions, [code]: { ...session, ...patch(session) } } };
    });

  const patchMessage = (code: string, key: string, patch: (message: BeamyMessage) => Partial<BeamyMessage>) =>
    patchSession(code, (session) => ({
      messages: session.messages.map((message) => (message.key === key ? { ...message, ...patch(message) } : message)),
    }));

  const setConversation = (code: string, conversationId?: string) => {
    if (get().sessions[code]?.conversationId === conversationId) return;

    patchSession(code, () => ({ conversationId }));
    updateStoredSession(code, { conversationId });
  };

  const loadFollowUps = async (code: string, key: string, messageId: string) => {
    try {
      const followUps = (await fetchFollowUps(code, messageId)).slice(0, 3);

      // Only for the answer that is still the latest one
      if (get().sessions[code]?.messages.at(-1)?.key === key) patchSession(code, () => ({ followUps }));
    } catch (error) {
      logFailure('could not load follow-up questions', error);
    }
  };

  const ask = async (code: string, key: string, query: string) => {
    const controller = new AbortController();
    let failure: BeamyFailure | undefined;
    let stopped = false;
    let answer = '';

    controllers.set(code, controller);

    const onEvent = (event: DifyStreamEvent) => {
      if (event.conversation_id) setConversation(code, event.conversation_id);

      if (event.task_id && get().sessions[code]?.taskId !== event.task_id) {
        patchSession(code, () => ({ taskId: event.task_id }));
      }

      // The stream also carries workflow and node progress, pings and TTS chunks, which Beamy ignores
      match(event.event)
        .with(P.union('message', 'agent_message'), () => {
          answer += event.answer ?? '';
          patchMessage(code, key, () => ({ answer, id: event.message_id ?? null, status: 'streaming' }));
        })
        .with('message_replace', () => {
          answer = event.answer ?? '';
          patchMessage(code, key, () => ({ answer }));
        })
        .with('error', () => {
          failure = 'unavailable';
          logFailure(`answer failed (${event.status} ${event.code})`, event.message);
        })
        .with('workflow_finished', () => {
          // A failed chatflow ends with this event alone, no `error` event (Dify 1.20)
          if (event.data?.status === 'failed') {
            failure = 'unavailable';
            logFailure('answer workflow failed', event.data.error);
          } else if (event.data?.status === 'stopped') {
            stopped = true;
          }
        })
        .otherwise(() => {});
    };

    try {
      await streamChat(code, {
        conversationId: get().sessions[code]?.conversationId,
        onEvent,
        query,
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted) {
        stopped = true;
      } else {
        failure = error instanceof BeamyRequestError ? error.kind : 'unavailable';
        logFailure('could not get an answer', error);

        // The conversation is gone on the server (deleted, or from another account): start a new one
        if (error instanceof BeamyRequestError && error.status === 404) setConversation(code, undefined);
      }
    } finally {
      if (controllers.get(code) === controller) controllers.delete(code);

      patchSession(code, () => ({ taskId: undefined }));
    }

    if (stopped) {
      patchMessage(code, key, () => ({ status: 'stopped' }));

      return;
    }

    if (failure || !answer.trim()) {
      patchMessage(code, key, () => ({ error: failure ?? 'unavailable', status: 'error' }));

      return;
    }

    patchMessage(code, key, () => ({ status: 'done' }));

    const { followUpsEnabled, messages } = get().sessions[code] ?? emptySession();
    const messageId = messages.find((message) => message.key === key)?.id;

    if (followUpsEnabled && messageId) await loadFollowUps(code, key, messageId);
  };

  return {
    newChat: (code) => {
      if (isBusy(get().sessions[code])) get().stop(code);

      setConversation(code, undefined);
      patchSession(code, () => ({ followUps: [], messages: [] }));
    },

    open: (code) => {
      if (get().sessions[code]) return;

      const { conversationId } = getStoredSession(code);

      set((state) => ({
        sessions: {
          ...state.sessions,
          [code]: { ...emptySession(), conversationId, history: conversationId ? 'loading' : 'done' },
        },
      }));

      fetchBotSettings(code)
        .then(({ followUps }) => patchSession(code, () => ({ followUpsEnabled: followUps })))
        .catch((error) => logFailure('could not load the bot settings', error));

      if (!conversationId) return;

      fetchHistory(code, conversationId)
        .then((history) => {
          const messages: BeamyMessage[] = history.map((item) => ({
            answer: item.answer ?? '',
            error: item.status === 'error' || !item.answer ? 'unavailable' : undefined,
            feedback: item.feedback?.rating ?? null,
            id: item.id,
            key: nextKey(),
            query: item.query ?? '',
            status: item.status === 'error' || !item.answer ? 'error' : 'done',
          }));

          patchSession(code, (session) => ({ history: 'done', messages: [...messages, ...session.messages] }));
        })
        .catch((error) => {
          logFailure('could not restore the conversation', error);

          // Deleted or foreign conversation: start a new one. A network failure keeps it to continue later.
          if (error instanceof BeamyRequestError && error.kind === 'unavailable') setConversation(code, undefined);

          patchSession(code, () => ({ history: 'done' }));
        });
    },

    rate: async (code, key, rating) => {
      const message = get().sessions[code]?.messages.find((item) => item.key === key);

      if (!message?.id) return;

      const previous = message.feedback ?? null;

      patchMessage(code, key, () => ({ feedback: rating }));

      try {
        await sendFeedback(code, message.id, rating);
      } catch (error) {
        logFailure('could not save the rating', error);
        patchMessage(code, key, () => ({ feedback: previous }));
      }
    },

    retry: async (code, key) => {
      const session = get().sessions[code];
      const message = session?.messages.find((item) => item.key === key);

      if (!message || isBusy(session)) return;

      patchMessage(code, key, () => ({ answer: '', error: undefined, id: null, status: 'pending' }));
      patchSession(code, () => ({ followUps: [] }));
      await ask(code, key, message.query);
    },

    send: async (code, rawQuery) => {
      const query = rawQuery.trim();
      const session = get().sessions[code];

      if (!query || isBusy(session) || session?.history === 'loading') return;

      const key = nextKey();

      patchSession(code, (current) => ({
        followUps: [],
        messages: [...current.messages, { answer: '', id: null, key, query, status: 'pending' }],
      }));
      await ask(code, key, query);
    },

    sessions: {},

    stop: (code) => {
      const { taskId } = get().sessions[code] ?? {};

      controllers.get(code)?.abort();

      // Ends the generation on Dify as well, so it does not keep spending tokens
      if (taskId) {
        stopAnswer(code, taskId).catch((error) => logFailure('could not stop the answer on the server', error));
      }
    },
  };
});
