import formatDuration from '@core/helpers/duration-formatter';
import i18n from '@core/helpers/i18n';

const formatPreviewSeconds = (seconds: number): string => {
  if (!Number.isFinite(seconds) || Math.round(seconds) <= 0) {
    return `0 ${i18n.lang.monitor.second}`;
  }

  // The shared formatter drops seconds from hour-long estimates. Keep them
  // here so the displayed cut and travel portions still add up to the total.
  const remainder = Math.floor(seconds) % 60;

  return seconds >= 3600 && remainder
    ? formatDuration(seconds) + ' ' + formatDuration(remainder)
    : formatDuration(seconds);
};

/**
 * Formats a path preview duration with the localised units used by the canvas time estimate.
 * @param minutes duration in minutes (already scaled to the machine's estimate)
 */
const formatPreviewDuration = (minutes: number): string => formatPreviewSeconds(minutes * 60);

/**
 * The whole seconds `formatDuration` shows for a duration: it rounds below one minute and
 * truncates from one minute on. 0 for 0, negative or NaN input.
 */
export const toDisplaySeconds = (seconds: number): number => {
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;

  return seconds >= 60 ? Math.floor(seconds) : Math.round(seconds);
};

/**
 * Splits a total duration into cut and travel parts that add up to the displayed total.
 * @param totalSeconds total duration in seconds (already scaled to the machine's estimate)
 * @param cutShare share of the total spent with the laser on, 0..1 (NaN counts as 0)
 */
export const splitPreviewDuration = (
  totalSeconds: number,
  cutShare: number,
): { cut: string; total: string; travel: string } => {
  const whole = toDisplaySeconds(totalSeconds);
  const share = Number.isFinite(cutShare) ? Math.min(1, Math.max(0, cutShare)) : 0;
  const cut = Math.round(whole * share);

  return {
    cut: formatPreviewSeconds(cut),
    total: formatPreviewSeconds(totalSeconds),
    travel: formatPreviewSeconds(whole - cut),
  };
};

/**
 * Formats a duration as the timeline clock: `m:ss`, or `h:mm:ss` from one hour on.
 * @param seconds duration in seconds (already scaled to the machine's estimate)
 */
export const formatPreviewClock = (seconds: number): string => {
  const secs = toDisplaySeconds(seconds);
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  const pad = (num: number) => num.toString().padStart(2, '0');

  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
};

export default formatPreviewDuration;
