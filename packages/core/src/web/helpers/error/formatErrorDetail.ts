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
