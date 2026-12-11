/**
 * Beamy's link to Dify Cloud. It uses the web-app API that Dify's own chatbot page uses
 * (https://udify.app/api), identified by the bot's public share code and an anonymous passport,
 * so no API secret ships in the app (docs/prd/beamy-native-chat.md, decision 1).
 */
import type { DifyStreamEvent } from './parseSse';
import { readSseStream } from './parseSse';

const API_ROOT = 'https://udify.app/api';
const STORAGE_KEY = 'beamy-sessions';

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

interface StoredSession {
  conversationId?: string;
  passport?: string;
}

const readStoredSessions = (): Record<string, StoredSession> => {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');

    return parsed && typeof parsed === 'object' ? (parsed as Record<string, StoredSession>) : {};
  } catch {
    return {};
  }
};

export const getStoredSession = (code: string): StoredSession => readStoredSessions()[code] ?? {};

/** Merges into the stored session of a bot; an undefined value removes that field */
export const updateStoredSession = (code: string, patch: Partial<StoredSession>): void => {
  const sessions = readStoredSessions();
  const next: StoredSession = { ...sessions[code], ...patch };

  (Object.keys(next) as Array<keyof StoredSession>).forEach((key) => {
    if (next[key] === undefined) delete next[key];
  });

  sessions[code] = next;

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  } catch (error) {
    console.warn('Beamy: could not save the session', error);
  }
};

const passportRequests = new Map<string, Promise<string>>();

const fetchPassport = (code: string): Promise<string> => {
  const pending = passportRequests.get(code);

  if (pending) return pending;

  const request = (async () => {
    let response: Response;

    try {
      response = await fetch(`${API_ROOT}/passport`, { headers: { 'X-App-Code': code } });
    } catch (error) {
      throw new BeamyRequestError(`passport: ${String(error)}`, 'network');
    }

    if (!response.ok) {
      throw new BeamyRequestError(`passport → ${response.status}`, 'unavailable', response.status);
    }

    const { access_token: passport } = (await response.json()) as { access_token?: string };

    if (!passport) throw new BeamyRequestError('passport: no token', 'unavailable');

    updateStoredSession(code, { passport });

    return passport;
  })();

  passportRequests.set(code, request);
  request.then(
    () => passportRequests.delete(code),
    () => passportRequests.delete(code),
  );

  return request;
};

type RequestOptions = NonNullable<Parameters<typeof fetch>[1]>;

const request = async (code: string, path: string, init: RequestOptions = {}, isRetry = false): Promise<Response> => {
  const passport = getStoredSession(code).passport ?? (await fetchPassport(code));
  let response: Response;

  try {
    response = await fetch(`${API_ROOT}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', 'X-App-Code': code, 'X-App-Passport': passport },
    });
  } catch (error) {
    // An abort is the caller's own doing, not a network failure
    if (init.signal?.aborted) throw error;

    throw new BeamyRequestError(`${init.method ?? 'GET'} ${path}: ${String(error)}`, 'network');
  }

  // The passport was revoked or belongs to an older Dify release: get a new one, once
  if (response.status === 401 && !isRetry) {
    updateStoredSession(code, { passport: undefined });

    return request(code, path, init, true);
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

export const fetchBotSettings = async (code: string): Promise<BeamyBotSettings> => {
  const response = await request(code, '/parameters');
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
export const fetchHistory = async (code: string, conversationId: string, limit = 20): Promise<DifyHistoryMessage[]> => {
  const params = new URLSearchParams({ conversation_id: conversationId, limit: String(limit) });
  const response = await request(code, `/messages?${params}`);
  const { data } = (await response.json()) as { data?: DifyHistoryMessage[] };

  return data ?? [];
};

export const fetchFollowUps = async (code: string, messageId: string): Promise<string[]> => {
  const response = await request(code, `/messages/${encodeURIComponent(messageId)}/suggested-questions`);
  const { data } = (await response.json()) as { data?: unknown };

  return Array.isArray(data) ? data.filter((item): item is string => typeof item === 'string' && !!item.trim()) : [];
};

export const sendFeedback = async (code: string, messageId: string, rating: BeamyRating | null): Promise<void> => {
  await request(code, `/messages/${encodeURIComponent(messageId)}/feedbacks`, {
    body: JSON.stringify({ rating }),
    method: 'POST',
  });
};

export const stopAnswer = async (code: string, taskId: string): Promise<void> => {
  await request(code, `/chat-messages/${encodeURIComponent(taskId)}/stop`, { body: '{}', method: 'POST' });
};

export interface StreamChatOptions {
  conversationId?: string;
  onEvent: (event: DifyStreamEvent) => void;
  query: string;
  signal: AbortSignal;
}

/** Sends a question and reports the answer's stream events until it ends */
export const streamChat = async (
  code: string,
  { conversationId, onEvent, query, signal }: StreamChatOptions,
): Promise<void> => {
  const response = await request(code, '/chat-messages', {
    body: JSON.stringify({
      conversation_id: conversationId ?? '',
      inputs: {},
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
