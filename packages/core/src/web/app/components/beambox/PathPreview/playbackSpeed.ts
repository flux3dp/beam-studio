import { sprintf } from 'sprintf-js';

import i18n from '@core/helpers/i18n';

/** Spoken value of the playback speed slider, e.g. "2 times normal speed". */
export const getSpeedValueText = (multiplier: number): string =>
  sprintf(i18n.lang.beambox.path_preview.speed_value, String(multiplier));
