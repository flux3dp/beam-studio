import type { QRCodeProps } from 'antd';

export type ErrorLevel = NonNullable<QRCodeProps['errorLevel']>;

/** Error correction a new QR code starts with: M, 15% */
export const DEFAULT_ERROR_LEVEL: ErrorLevel = 'M';

/** Smallest side length of an imported QR code, in mm */
export const MIN_QR_SIDE_LENGTH = 5;
/** Side length of an imported QR code when the work area allows it, in mm */
export const DEFAULT_QR_SIDE_LENGTH = 30;

/** A length in mm as shown to the user: at most 2 decimals in mm, 4 in inches */
export const formatLength = (mm: number, isInch: boolean): string => {
  const decimals = isInch ? 4 : 2;
  const shown = isInch ? mm / 25.4 : mm;

  return String(Math.round(shown * 10 ** decimals) / 10 ** decimals);
};

/** The typed text in mm, or null when it is not a number */
export const parseLength = (text: string, isInch: boolean): null | number => {
  const normalized = text.trim().replaceAll(',', '.');
  const value = /^[-+]?(\d+\.?\d*|\.\d+)$/.test(normalized) ? Number.parseFloat(normalized) : Number.NaN;

  return Number.isFinite(value) ? value * (isInch ? 25.4 : 1) : null;
};

/** Whether `mm` lies in [min, max], compared as shown so a displayed bound is never out of range */
export const isLengthInRange = (mm: null | number, min: number, max: number, isInch: boolean): boolean => {
  if (mm === null || !Number.isFinite(mm)) return false;

  const shown = (value: number) => Number(formatLength(value, isInch));

  return shown(mm) >= shown(min) && shown(mm) <= shown(max);
};
