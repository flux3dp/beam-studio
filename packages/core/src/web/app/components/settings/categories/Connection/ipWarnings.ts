/** Prefix of the IP rows' entries in the Preferences warnings, which keep Apply disabled */
export const IP_WARNING_PREFIX = 'ip-';

export const getIpWarningKey = (rowId: string): string => `${IP_WARNING_PREFIX}${rowId}`;

export const hasIpWarning = (warnings: Record<string, string>): boolean =>
  Object.keys(warnings).some((key) => key.startsWith(IP_WARNING_PREFIX));
