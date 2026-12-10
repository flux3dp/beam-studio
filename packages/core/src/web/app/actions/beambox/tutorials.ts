import { sprintf } from 'sprintf-js';

import Alert from '@core/app/actions/alert-caller';
import Dialog from '@core/app/actions/dialog-caller';
import Progress from '@core/app/actions/progress-caller';
import { generateInterfaceTutorial, generateNewUserTutorial } from '@core/app/constants/tutorial-constants';
import { discoverManager } from '@core/helpers/api/discover';
import getDevice from '@core/helpers/device/get-device';
import { hashMap } from '@core/helpers/hashHelper';
import i18n from '@core/helpers/i18n';
import type { TutorialOutcome } from '@core/interfaces/ITutorial';

const getMachineForTutorial = async () =>
  new Promise((resolve) => {
    let resolved = false;
    const unregister = discoverManager.register('tutorial', (machines) => {
      if (machines.length > 0) {
        resolve(true);
        unregister();
        resolved = true;
      }
    });

    setTimeout(() => {
      if (!resolved) {
        resolve(false);
        unregister();
      }
    }, 3000);
  });

/**
 * @param callback the tutorial ended: 'completed' on its last step, 'skipped' when the user ended it early
 * @param onSkip the tutorial did not start: no machine was found and the user skipped, or no machine was picked
 */
const startNewUserTutorial = async (
  callback: (outcome: TutorialOutcome) => void,
  onSkip?: () => void,
): Promise<void> => {
  const LANG = i18n.lang.tutorial;

  Progress.openNonstopProgress({
    id: 'tutorial-find-machine',
    message: LANG.look_for_machine,
  });

  const isAnyMachineAvailable = await getMachineForTutorial();

  Progress.popById('tutorial-find-machine');

  if (isAnyMachineAvailable) {
    const { device } = await getDevice();

    if (!device) {
      // cancelling the machine picker ends the tutorial: say so, as the Skip button does
      Alert.popUp({ message: LANG.skip_tutorial });
      onSkip?.();

      return;
    }

    const newUserTutorial = generateNewUserTutorial(device.model);

    await Dialog.showTutorial(newUserTutorial, callback);
  } else {
    const buttons = [
      {
        className: 'btn-default primary',
        label: LANG.set_connection,
        onClick: () => {
          window.location.hash = hashMap.machineSetup;
        },
      },
      {
        className: 'btn-default primary',
        label: LANG.retry,
        onClick: () => startNewUserTutorial(callback, onSkip),
      },
      {
        className: 'btn-default',
        // Esc takes the Skip path, so the start-up chain always continues exactly once
        isDismiss: true,
        label: LANG.skip,
        onClick: () => {
          Alert.popUp({
            message: LANG.skip_tutorial,
          });
          onSkip?.();
        },
      },
    ];

    Alert.popUp({
      buttons,
      message: sprintf(LANG.unable_to_find_machine, {
        help: i18n.lang.topbar.menu.help,
        skip: LANG.skip,
        tour: i18n.lang.topbar.menu.show_ui_intro,
      }),
    });
  }
};

const startInterfaceTutorial = async (callback: (outcome: TutorialOutcome) => void) => {
  await Dialog.showTutorial(generateInterfaceTutorial(), callback);
};

export default {
  startInterfaceTutorial,
  startNewUserTutorial,
};
