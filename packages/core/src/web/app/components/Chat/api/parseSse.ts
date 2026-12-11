/** One `data:` payload of a Dify chat stream; only the fields Beamy reads are typed */
export interface DifyStreamEvent {
  answer?: string;
  /** error event: Dify's error code */
  code?: string;
  conversation_id?: string;
  /** workflow events */
  data?: { error?: null | string; status?: string };
  event: string;
  /** error event: human-readable message */
  message?: string;
  message_id?: string;
  /** error event: HTTP-like status */
  status?: number;
  task_id?: string;
}

const BLOCK_SEPARATOR = '\n\n';

const parseBlock = (block: string, onEvent: (event: DifyStreamEvent) => void): void => {
  const data = block
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trimStart())
    .join('\n');

  // Comment and `event: ping` blocks carry no data
  if (!data) return;

  let event: DifyStreamEvent;

  try {
    event = JSON.parse(data) as DifyStreamEvent;
  } catch {
    console.warn('Beamy: skipped an unreadable stream event', data);

    return;
  }

  if (event && typeof event.event === 'string') onEvent(event);
};

/**
 * Reads a server-sent-events body (fetch, not EventSource: the chat request is a POST) and calls
 * onEvent with each JSON `data:` payload in order. Resolves when the stream ends; rejects when the
 * read fails, including on abort.
 */
export const readSseStream = async (
  body: ReadableStream<Uint8Array>,
  onEvent: (event: DifyStreamEvent) => void,
): Promise<void> => {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const drain = () => {
    buffer = buffer.replace(/\r\n/g, '\n');

    let index = buffer.indexOf(BLOCK_SEPARATOR);

    while (index >= 0) {
      parseBlock(buffer.slice(0, index), onEvent);
      buffer = buffer.slice(index + BLOCK_SEPARATOR.length);
      index = buffer.indexOf(BLOCK_SEPARATOR);
    }
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();

      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      drain();
    }

    buffer += decoder.decode();
    drain();

    if (buffer.trim()) parseBlock(buffer, onEvent);
  } finally {
    reader.releaseLock();
  }
};
