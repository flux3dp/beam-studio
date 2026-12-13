/**
 * Beamy's link to Dify Cloud. It uses the web-app API that Dify's own chatbot page uses
 * (https://udify.app/api), identified by the app's public share code and an anonymous passport,
 * so no API secret ships in the app (docs/prd/beamy-native-chat.md, decision 1).
 */
import { BEAMY_APP_CODE } from '../bots';

import type { DifyStreamEvent } from './parseSse';
import { readSseStream } from './parseSse';

const API_ROOT = 'https://udify.app/api';
const STORAGE_KEY = 'beamy-chat';

export type BeamyFailure = 'network' | 'unavailable';
export type BeamyRating = 'dislike' | 'like';

export class BeamyRequestError extends Error {
  readonly kind: BeamyFailure;

  readonly status?: number;

  constructor(message: string, kind: BeamyFailure, status?: number) {
    super(message);
    this.name = 'BeamyRequestError';
    this.kind = kind;
    this.status = status;
  }
}

interface StoredState {
  /** Last conversation per machine: Dify keeps a conversation's inputs, so each machine has its own */
  conversations?: Record<string, string>;
  passport?: string;
}

const readStored = (): StoredState => {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');

    return parsed && typeof parsed === 'object' ? (parsed as StoredState) : {};
  } catch {
    return {};
  }
};

const writeStored = (state: StoredState): void => {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn('Beamy: could not save the session', error);
  }
};

export const getStoredConversation = (machine: string): string | undefined => readStored().conversations?.[machine];

/** Remembers the machine's conversation; undefined forgets it */
export const setStoredConversation = (machine: string, conversationId: string | undefined): void => {
  const state = readStored();
  const conversations = { ...state.conversations };

  if (conversationId) conversations[machine] = conversationId;
  else delete conversations[machine];

  writeStored({ ...state, conversations });
};

const setStoredPassport = (passport: string | undefined): void => {
  const state = readStored();

  writeStored({ ...state, passport });
};

let passportRequest: null | Promise<string> = null;

const fetchPassport = (): Promise<string> => {
  if (passportRequest) return passportRequest;

  passportRequest = (async () => {
    let response: Response;

    try {
      response = await fetch(`${API_ROOT}/passport`, { headers: { 'X-App-Code': BEAMY_APP_CODE } });
    } catch (error) {
      throw new BeamyRequestError(`passport: ${String(error)}`, 'network');
    }

    if (!response.ok) {
      // Keep the passport endpoint's status in the log only. It cannot invalidate a conversation.
      throw new BeamyRequestError(`passport → ${response.status}`, 'unavailable');
    }

    const { access_token: passport } = (await response.json()) as { access_token?: string };

    if (!passport) throw new BeamyRequestError('passport: no token', 'unavailable');

    setStoredPassport(passport);

    return passport;
  })();

  passportRequest.then(
    () => {
      passportRequest = null;
    },
    () => {
      passportRequest = null;
    },
  );

  return passportRequest;
};

type RequestOptions = NonNullable<Parameters<typeof fetch>[1]>;

const request = async (path: string, init: RequestOptions = {}, isRetry = false): Promise<Response> => {
  const passport = readStored().passport ?? (await fetchPassport());
  let response: Response;

  try {
    response = await fetch(`${API_ROOT}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', 'X-App-Code': BEAMY_APP_CODE, 'X-App-Passport': passport },
    });
  } catch (error) {
    // An abort is the caller's own doing, not a network failure
    if (init.signal?.aborted) throw error;

    throw new BeamyRequestError(`${init.method ?? 'GET'} ${path}: ${String(error)}`, 'network');
  }

  // The passport was revoked or belongs to an older Dify release: get a new one, once
  if (response.status === 401 && !isRetry) {
    setStoredPassport(undefined);

    return request(path, init, true);
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '');

    throw new BeamyRequestError(
      `${init.method ?? 'GET'} ${path} → ${response.status} ${detail}`,
      'unavailable',
      response.status,
    );
  }

  return response;
};

export interface BeamyBotSettings {
  followUps: boolean;
}

export const fetchBotSettings = async (): Promise<BeamyBotSettings> => {
  const response = await request('/parameters');
  const parameters = (await response.json()) as { suggested_questions_after_answer?: { enabled?: boolean } };

  return { followUps: !!parameters.suggested_questions_after_answer?.enabled };
};

export interface DifyHistoryMessage {
  answer: string;
  error?: null | string;
  feedback?: null | { rating?: BeamyRating | null };
  id: string;
  query: string;
  status?: string;
}

/** The latest turns of a conversation, oldest first */
export const fetchHistory = async (conversationId: string, limit = 20): Promise<DifyHistoryMessage[]> => {
  const params = new URLSearchParams({ conversation_id: conversationId, limit: String(limit) });
  const response = await request(`/messages?${params}`);
  const { data } = (await response.json()) as { data?: DifyHistoryMessage[] };

  return data ?? [];
};

export const fetchFollowUps = async (messageId: string): Promise<string[]> => {
  const response = await request(`/messages/${encodeURIComponent(messageId)}/suggested-questions`);
  const { data } = (await response.json()) as { data?: unknown };

  return Array.isArray(data) ? data.filter((item): item is string => typeof item === 'string' && !!item.trim()) : [];
};

export const sendFeedback = async (messageId: string, rating: BeamyRating | null): Promise<void> => {
  await request(`/messages/${encodeURIComponent(messageId)}/feedbacks`, {
    body: JSON.stringify({ rating }),
    method: 'POST',
  });
};

export const stopAnswer = async (taskId: string): Promise<void> => {
  await request(`/chat-messages/${encodeURIComponent(taskId)}/stop`, { body: '{}', method: 'POST' });
};

/** Inputs of the unified chatflow; Dify keeps them for the whole conversation */
export interface BeamyInputs {
  /** Beam Studio's interface language, used when the question's own language is unclear */
  language: string;
  /** Machine family selected in Beam Studio, used when the question names no machine */
  machine: string;
}

export interface StreamChatOptions {
  conversationId?: string;
  inputs: BeamyInputs;
  onEvent: (event: DifyStreamEvent) => void;
  query: string;
  signal: AbortSignal;
}

/** Sends a question and reports the answer's stream events until it ends */
export const streamChat = async ({
  conversationId,
  inputs,
  onEvent,
  query,
  signal,
}: StreamChatOptions): Promise<void> => {
  const response = await request('/chat-messages', {
    body: JSON.stringify({
      conversation_id: conversationId ?? '',
      inputs,
      query,
      response_mode: 'streaming',
    }),
    method: 'POST',
    signal,
  });

  if (!response.body) throw new BeamyRequestError('chat-messages: empty body', 'unavailable');

  try {
    await readSseStream(response.body, onEvent);
  } catch (error) {
    if (signal.aborted) throw error;

    throw new BeamyRequestError(`chat-messages stream: ${String(error)}`, 'network');
  }
};
