import { escapeHtml } from '@core/helpers/device-error-handler';

/**
 * The detail the machine sent with a failed command (`{ error: ['A', 'B'] }`), as one HTML-escaped
 * line `A_B` to show under an alert message, or '' when there is none.
 */
export const formatErrorDetail = (error: unknown): string => {
  const detail = (error as null | undefined | { error?: unknown })?.error;
  const tokens = (Array.isArray(detail) ? detail : [detail]).filter(
    (token): token is string => typeof token === 'string' && token.trim().length > 0,
  );

  return escapeHtml(tokens.join('_'));
};

/** `message`, plus the machine's error detail on its own line when there is one. */
export const withErrorDetail = (message: string, error: unknown): string => {
  const detail = formatErrorDetail(error);

  return detail ? `${message}\n${detail}` : message;
};

/**
 * `message`, plus backend or exception text on its own line as the technical detail, shown literally
 * (HTML-escaped, trimmed). Without any text the message is shown alone.
 */
export const withTextDetail = (message: string, detail: unknown): string => {
  const text = String(detail ?? '').trim();

  return text ? `${message}\n${escapeHtml(text)}` : message;
};
