/**
 * What went wrong, as text a person can read. The machine connection rejects with plain objects
 * (`{ status: 'error', error: [...] }`, `{ error: 'TASK_QUEUE_OVERFLOW' }`, a websocket event), which `String()`
 * turns into "[object Object]".
 */
export const describeError = (error: unknown): string => {
  if (error === null || error === undefined) return '未知的錯誤';

  if (typeof error === 'string') return error || '未知的錯誤';

  if (typeof error !== 'object') return String(error);

  if (Array.isArray(error)) return error.map(describeError).join(' ') || '未知的錯誤';

  const obj = error as Record<string, unknown>;
  const parts: string[] = [];
  const add = (value: unknown): void => {
    if (value === null || value === undefined || value === '') return;

    const text = typeof value === 'object' ? describeError(value) : String(value);

    if (text && text !== '[object Object]' && !parts.includes(text)) parts.push(text);
  };

  ['message', 'error', 'info', 'reason', 'data', 'cmd', 'code', 'error_code', 'status', 'type'].forEach((key) => add(obj[key]));

  if (parts.length) return parts.join(' / ');

  try {
    const json = JSON.stringify(error);

    if (json && json !== '{}') return json;
  } catch {
    // circular: fall through
  }

  return error.constructor?.name && error.constructor !== Object ? `未知的錯誤（${error.constructor.name}）` : '未知的錯誤';
};
