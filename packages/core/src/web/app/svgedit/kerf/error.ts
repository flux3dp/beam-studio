import en from '@core/app/lang/en';
import i18n from '@core/helpers/i18n';

export class KerfError extends Error {
  private reported = false;

  constructor(message: 'kerf_already_applied' | 'kerf_error' | 'kerf_unsupported' = 'kerf_error') {
    super(i18n.lang.beambox.right_panel.laser_panel[message] ?? en.beambox.right_panel.laser_panel[message]);
    this.name = 'KerfError';
  }

  // Job preparation and the preview can both catch the same error.
  reportOnce(show: (message: string) => void) {
    if (this.reported) return;

    this.reported = true;
    show(this.message);
  }
}
