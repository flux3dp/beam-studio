import { match, P } from 'ts-pattern';
import { create } from 'zustand';

import { getActiveLang } from '@core/helpers/i18n';

import type { BeamyFailure, BeamyRating } from './api/difyClient';
import {
  BeamyRequestError,
  fetchBotSettings,
  fetchFollowUps,
  fetchHistory,
  getStoredConversation,
  sendFeedback,
  setStoredConversation,
  stopAnswer,
  streamChat,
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
  history: 'done' | 'failed' | 'loading';
  messages: BeamyMessage[];
  taskId?: string;
}

interface BeamyState {
  newChat: (machine: string) => void;
  /** Creates the machine's session on first use and restores its last conversation */
  open: (machine: string) => void;
  rate: (machine: string, key: string, rating: BeamyRating | null) => Promise<void>;
  retry: (machine: string, key: string) => Promise<void>;
  send: (machine: string, query: string) => Promise<void>;
  sessions: Record<string, BeamySession>;
  stop: (machine: string) => void;
}

const emptySession = (): BeamySession => ({ followUps: [], followUpsEnabled: false, history: 'done', messages: [] });

let keySeed = 0;
const nextKey = () => {
  keySeed += 1;

  return `beamy-${keySeed}`;
};

/** In-flight answers by machine; kept out of the store because they are not state to render */
const controllers = new Map<string, AbortController>();

const logFailure = (context: string, error: unknown) => console.warn(`Beamy: ${context}`, error);

export const isBusy = (session?: BeamySession): boolean => {
  const last = session?.messages.at(-1);

  return last?.status === 'pending' || last?.status === 'streaming';
};

export const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

const canAsk = (session?: BeamySession) => !isOffline() && !isBusy(session) && (!session || session.history === 'done');

export const useBeamyStore = create<BeamyState>((set, get) => {
  const patchSession = (machine: string, patch: (session: BeamySession) => Partial<BeamySession>) =>
    set((state) => {
      const session = state.sessions[machine] ?? emptySession();

      return { sessions: { ...state.sessions, [machine]: { ...session, ...patch(session) } } };
    });

  const patchMessage = (machine: string, key: string, patch: (message: BeamyMessage) => Partial<BeamyMessage>) =>
    patchSession(machine, (session) => ({
      messages: session.messages.map((message) => (message.key === key ? { ...message, ...patch(message) } : message)),
    }));

  const setConversation = (machine: string, conversationId?: string) => {
    if (get().sessions[machine]?.conversationId === conversationId) return;

    patchSession(machine, () => ({ conversationId }));
    setStoredConversation(machine, conversationId);
  };

  const loadFollowUps = async (machine: string, key: string, messageId: string) => {
    try {
      const followUps = (await fetchFollowUps(messageId)).slice(0, 3);

      // Only for the answer that is still the latest one
      if (get().sessions[machine]?.messages.at(-1)?.key === key) patchSession(machine, () => ({ followUps }));
    } catch (error) {
      logFailure('could not load follow-up questions', error);
    }
  };

  const ask = async (machine: string, key: string, query: string) => {
    const controller = new AbortController();
    let failure: BeamyFailure | undefined;
    let stopped = false;
    let answer = '';

    controllers.set(machine, controller);

    const onEvent = (event: DifyStreamEvent) => {
      if (event.conversation_id) setConversation(machine, event.conversation_id);

      if (event.task_id && get().sessions[machine]?.taskId !== event.task_id) {
        patchSession(machine, () => ({ taskId: event.task_id }));
      }

      // The stream also carries workflow and node progress, pings and TTS chunks, which Beamy ignores
      match(event.event)
        .with(P.union('message', 'agent_message'), () => {
          answer += event.answer ?? '';
          patchMessage(machine, key, () => ({ answer, id: event.message_id ?? null, status: 'streaming' }));
        })
        .with('message_replace', () => {
          answer = event.answer ?? '';
          patchMessage(machine, key, () => ({ answer }));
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
      await streamChat({
        conversationId: get().sessions[machine]?.conversationId,
        inputs: { language: getActiveLang(), machine },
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
        if (error instanceof BeamyRequestError && error.status === 404) setConversation(machine, undefined);
      }
    } finally {
      if (controllers.get(machine) === controller) controllers.delete(machine);

      patchSession(machine, () => ({ taskId: undefined }));
    }

    if (stopped) {
      patchMessage(machine, key, () => ({ status: 'stopped' }));

      return;
    }

    if (failure || !answer.trim()) {
      patchMessage(machine, key, () => ({ error: failure ?? 'unavailable', status: 'error' }));

      return;
    }

    patchMessage(machine, key, () => ({ status: 'done' }));

    const { followUpsEnabled, messages } = get().sessions[machine] ?? emptySession();
    const messageId = messages.find((message) => message.key === key)?.id;

    if (followUpsEnabled && messageId) await loadFollowUps(machine, key, messageId);
  };

  return {
    newChat: (machine) => {
      if (isBusy(get().sessions[machine])) get().stop(machine);

      setConversation(machine, undefined);
      patchSession(machine, () => ({ followUps: [], history: 'done', messages: [] }));
    },

    open: (machine) => {
      const current = get().sessions[machine];

      if (current && current.history !== 'failed') return;

      const conversationId = current?.conversationId ?? getStoredConversation(machine);
      const history = conversationId ? (isOffline() ? 'failed' : 'loading') : 'done';

      set((state) => ({
        sessions: {
          ...state.sessions,
          [machine]: { ...emptySession(), conversationId, history },
        },
      }));

      if (history === 'failed') return;

      fetchBotSettings()
        .then(({ followUps }) => patchSession(machine, () => ({ followUpsEnabled: followUps })))
        .catch((error) => logFailure('could not load the bot settings', error));

      if (!conversationId) return;

      // New chat can discard the conversation before this request settles.
      const stillRestoring = () => get().sessions[machine]?.conversationId === conversationId;

      fetchHistory(conversationId)
        .then((items) => {
          if (!stillRestoring()) return;

          const messages: BeamyMessage[] = items.map((item) => ({
            answer: item.answer ?? '',
            error: item.status === 'error' || !item.answer ? 'unavailable' : undefined,
            feedback: item.feedback?.rating ?? null,
            id: item.id,
            key: nextKey(),
            query: item.query ?? '',
            status: item.status === 'error' || !item.answer ? 'error' : 'done',
          }));

          patchSession(machine, (session) => ({ history: 'done', messages: [...messages, ...session.messages] }));
        })
        .catch((error) => {
          if (!stillRestoring()) return;

          logFailure('could not restore the conversation', error);

          if (error instanceof BeamyRequestError && (error.status === 401 || error.status === 404)) {
            get().newChat(machine);
          } else {
            patchSession(machine, () => ({ history: 'failed' }));
          }
        });
    },

    rate: async (machine, key, rating) => {
      const message = get().sessions[machine]?.messages.find((item) => item.key === key);

      if (!message?.id) return;

      const previous = message.feedback ?? null;

      patchMessage(machine, key, () => ({ feedback: rating }));

      try {
        await sendFeedback(message.id, rating);
      } catch (error) {
        logFailure('could not save the rating', error);
        patchMessage(machine, key, () => ({ feedback: previous }));
      }
    },

    retry: async (machine, key) => {
      const session = get().sessions[machine];
      const message = session?.messages.find((item) => item.key === key);

      if (!message || !canAsk(session)) return;

      patchMessage(machine, key, () => ({ answer: '', error: undefined, id: null, status: 'pending' }));
      patchSession(machine, () => ({ followUps: [] }));
      await ask(machine, key, message.query);
    },

    send: async (machine, rawQuery) => {
      const query = rawQuery.trim();
      const session = get().sessions[machine];

      if (!query || !canAsk(session)) return;

      const key = nextKey();

      patchSession(machine, (current) => ({
        followUps: [],
        messages: [...current.messages, { answer: '', id: null, key, query, status: 'pending' }],
      }));
      await ask(machine, key, query);
    },

    sessions: {},

    stop: (machine) => {
      const { taskId } = get().sessions[machine] ?? {};

      controllers.get(machine)?.abort();

      // Ends the generation on Dify as well, so it does not keep spending tokens
      if (taskId) {
        stopAnswer(taskId).catch((error) => logFailure('could not stop the answer on the server', error));
      }
    },
  };
});
