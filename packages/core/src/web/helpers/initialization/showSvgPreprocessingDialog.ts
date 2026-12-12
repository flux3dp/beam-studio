import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import tabController from '@core/app/actions/tabController';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import i18n from '@core/helpers/i18n';
import isWeb from '@core/helpers/is-web';
import storage from '@core/implementations/storage';

const claimInvitation = (): boolean => {
  const preference = storage.get('beambox-preference', false);

  if (!preference || preference['svg-preprocessing'] !== undefined) return false;

  // Persist the conservative choice before opening the dialog. Closing a tab mid-question
  // must neither enable the engine nor leave another window waiting to ask the same thing.
  useGlobalPreferenceStore.getState().set('svg-preprocessing', false);

  return storage.get('beambox-preference', false)?.['svg-preprocessing'] === false;
};

const showSvgPreprocessingDialog = async (): Promise<void> => {
  if (!isWeb() && !tabController.getIsFirstTab()) return;

  try {
    // Re-read the profile inside the lock. Release it before awaiting any user input.
    const claimed = navigator.locks
      ? await navigator.locks.request('beam-studio:svg-preprocessing', claimInvitation)
      : claimInvitation();

    if (!claimed) return;

    const { lang } = i18n;
    const { settings } = lang;
    const location = [lang.topbar.menu.preferences, settings.groups.editor, settings.groups.performance].join(' → ');
    const enabled = await new Promise<boolean>((resolve) => {
      alertCaller.popUp({
        buttons: [
          {
            autoFocus: true,
            isDismiss: true,
            label: lang.beambox.popup.path_engine_upgrade.keep_current,
            onClick: () => resolve(false),
          },
          { label: lang.global.enable, onClick: () => resolve(true), type: 'primary' },
        ],
        caption: settings.svg_preprocessing,
        footerLayout: 'stack-below-600',
        id: 'svg-preprocessing-upgrade',
        message: [settings.svg_preprocessing_description, sprintf(settings.svg_preprocessing_invite, location)].join(
          '\n',
        ),
        onClose: () => resolve(false),
      });
    });

    if (enabled) useGlobalPreferenceStore.getState().set('svg-preprocessing', true);
  } catch (error) {
    // A blocked storage API cannot safely record a one-time choice. Continue editor startup.
    console.warn('Could not save SVG preprocessing preference', error);
  }
};

export default showSvgPreprocessingDialog;
