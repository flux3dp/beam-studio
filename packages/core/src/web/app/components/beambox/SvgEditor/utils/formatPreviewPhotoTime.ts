import { sprintf } from 'sprintf-js';

import type { PreviewPhotoTime } from '@core/app/stores/cameraPreview';
import type { ILang } from '@core/interfaces/ILang';

const MINUTE = 60 * 1000;

const createFormatter = (locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => {
  try {
    return new Intl.DateTimeFormat(locale, options);
  } catch {
    // an unknown tag throws: any readable time beats none
    return new Intl.DateTimeFormat('en', options);
  }
};

/**
 * When, without the label: "Dec 10 9:10 AM", a same-day range "Dec 10 9:10 AM–9:24 AM", or both dates when
 * the range crosses midnight. A range within one minute reads as a single time.
 */
const formatWhen = ({ first, last }: { first: number; last: number }, locale: string) => {
  const dateFormatter = createFormatter(locale, { day: 'numeric', month: 'short' });
  const timeFormatter = createFormatter(locale, { hour: 'numeric', minute: '2-digit' });
  const formatDate = (time: number) => dateFormatter.format(new Date(time));
  const formatTime = (time: number) => timeFormatter.format(new Date(time));
  const formatDateTime = (time: number) => `${formatDate(time)} ${formatTime(time)}`;

  if (Math.floor(first / MINUTE) === Math.floor(last / MINUTE)) {
    return { isRange: false, text: formatDateTime(last) };
  }

  if (formatDate(first) === formatDate(last)) {
    return { isRange: true, text: `${formatDate(first)} ${formatTime(first)}–${formatTime(last)}` };
  }

  return { isRange: true, text: `${formatDateTime(first)}–${formatDateTime(last)}` };
};

/**
 * Caption for when the camera photo(s) on the canvas were taken, in the app language:
 * "Preview photo · Dec 10 9:10 AM", a same-day range "Preview photos · Dec 10 9:10 AM–9:24 AM",
 * or both dates when the range crosses midnight.
 */
const formatPreviewPhotoTime = (value: PreviewPhotoTime, lang: ILang['canvas_control'], locale: string): string => {
  if (value === 'unknown') return lang.preview_time_unknown;

  const { isRange, text } = formatWhen(value, locale);

  return sprintf(isRange ? lang.preview_photo_range : lang.preview_photo_time, text);
};

/**
 * The same moment without the "Preview photo" label, for beside a camera icon that stands for it:
 * "Dec 10 9:10 AM", "Dec 10 9:10 AM–9:24 AM", or "Time unavailable".
 */
export const formatPreviewPhotoTimeShort = (
  value: PreviewPhotoTime,
  lang: ILang['canvas_control'],
  locale: string,
): string => (value === 'unknown' ? lang.time_unavailable : formatWhen(value, locale).text);

export default formatPreviewPhotoTime;
