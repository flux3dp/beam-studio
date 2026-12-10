import formatDuration from '@core/helpers/duration-formatter';
import i18n from '@core/helpers/i18n';

/**
 * Formats a path preview duration with the localised units used by the canvas time estimate.
 * @param minutes duration in minutes (already scaled to the machine's estimate)
 */
const formatPreviewDuration = (minutes: number): string => {
  const seconds = minutes * 60;

  if (!seconds || Math.round(seconds) <= 0) {
    return `0 ${i18n.lang.monitor.second}`;
  }

  return formatDuration(seconds);
};

export default formatPreviewDuration;
