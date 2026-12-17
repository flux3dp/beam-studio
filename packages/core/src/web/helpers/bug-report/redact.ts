import { scrubReport } from '@core/helpers/error-report/scrub';

export const secretKey =
  /(?:password|passwd|passphrase|token|secret|private[-_]?key|api[-_]?key|flux-rsa-key|authorization|cookie|wifi[-_]?psk)/i;

export const hideCredentials = (key: string, value: unknown): unknown => {
  // WS frames are truncated by the logger, often before the PEM end marker.
  if (secretKey.test(key) || (typeof value === 'string' && /-----BEGIN [^\r\n-]*PRIVATE KEY-----/.test(value))) {
    return '[hidden]';
  }

  if (key === 'params' && value && typeof value === 'object' && 'data' in value) {
    return { ...value, data: '[hidden]' };
  }

  return value;
};

// Keep IPs for local diagnostics. Raw logs can still contain personal data, so warn before export.
export const cleanText = (text: string): string =>
  scrubReport(text)
    .replace(/-----BEGIN [^\r\n-]*PRIVATE KEY-----[\s\S]*?(?:-----END [^\r\n-]*PRIVATE KEY-----|$)/g, '[hidden]')
    .replace(/\b(Bearer|Basic) [a-z0-9.+/_=-]+/gi, '$1 [hidden]')
    .replace(
      /(\b(?:password|passwd|passphrase|access_token|refresh_token|token|authorization|api[_-]?key|secret|cookie)\b[ \t]*[:=][ \t]*)[^\r\n&",;]+/gi,
      '$1[hidden]',
    )
    .replace(
      /("(?:[^"\n]{0,80}(?:password|token|secret)|api[_-]?key|authorization|cookie)"\s*:\s*)"(?:[^"\\]|\\.)*"/gi,
      '$1"[hidden]"',
    );
