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
 * Caption for when the camera photo(s) on the canvas were taken, in the app language:
 * "Preview photo · Dec 10 9:10 AM", a same-day range "Preview photos · Dec 10 9:10 AM–9:24 AM",
 * or both dates when the range crosses midnight.
 */
const formatPreviewPhotoTime = (value: PreviewPhotoTime, lang: ILang['canvas_control'], locale: string): string => {
  if (value === 'unknown') return lang.preview_time_unknown;

  const dateFormatter = createFormatter(locale, { day: 'numeric', month: 'short' });
  const timeFormatter = createFormatter(locale, { hour: 'numeric', minute: '2-digit' });
  const formatDate = (time: number) => dateFormatter.format(new Date(time));
  const formatTime = (time: number) => timeFormatter.format(new Date(time));
  const formatDateTime = (time: number) => `${formatDate(time)} ${formatTime(time)}`;
  const { first, last } = value;

  if (Math.floor(first / MINUTE) === Math.floor(last / MINUTE)) {
    return sprintf(lang.preview_photo_time, formatDateTime(last));
  }

  if (formatDate(first) === formatDate(last)) {
    return sprintf(lang.preview_photo_range, `${formatDate(first)} ${formatTime(first)}–${formatTime(last)}`);
  }

  return sprintf(lang.preview_photo_range, `${formatDateTime(first)}–${formatDateTime(last)}`);
};

export default formatPreviewPhotoTime;
