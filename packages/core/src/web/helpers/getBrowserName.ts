export type BrowserName = 'Chrome' | 'Edge' | 'Firefox' | 'Safari' | 'Samsung Internet';

/**
 * Browser family from the user agent, for display only (e.g. the About dialog's system info).
 * Order matters: Samsung Internet and Edge also report "Chrome", and Chrome also reports "Safari".
 */
export const getBrowserName = (
  userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent,
): BrowserName | null => {
  if (/SamsungBrowser/.test(userAgent)) return 'Samsung Internet';

  if (/Edg(e|A|iOS)?\//.test(userAgent)) return 'Edge';

  if (/Firefox|FxiOS/.test(userAgent)) return 'Firefox';

  if (/Chrome|CriOS/.test(userAgent) && !/OPR\//.test(userAgent)) return 'Chrome';

  if (/Safari/.test(userAgent) && !/Chrome|Chromium|OPR\//.test(userAgent)) return 'Safari';

  return null;
};

export default getBrowserName;
