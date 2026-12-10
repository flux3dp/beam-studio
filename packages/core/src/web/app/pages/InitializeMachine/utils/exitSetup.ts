import dialog from '@core/app/actions/dialog-caller';
import windowLocationReload from '@core/app/actions/windowLocation';
import { getHomePage, hashMap } from '@core/helpers/hashHelper';
import isWeb from '@core/helpers/is-web';
import storage from '@core/implementations/storage';

import { isFirstRun } from './firstRun';
import { clearSetupProgress } from './setupProgress';

// Kept in its own light module so that setup progress can use it without pulling in the dialogs
export { isFirstRun };

const leaveSetup = (target: string): void => {
  dialog.showLoadingWindow();
  window.location.hash = target;
  windowLocationReload();
};

/**
 * Leave setup without connecting a machine: "Set Up Later" on first run, "Cancel" when a machine is
 * being added later. Setup stays optional, so first run is marked as done either way.
 */
export const exitSetup = (): void => {
  if (isFirstRun()) storage.set('new-user', true);

  clearSetupProgress();
  storage.set('printer-is-ready', true);
  leaveSetup(getHomePage());
};

/**
 * Leave setup after a machine was connected. `wasFirstRun` must be read before the device is stored.
 * A first-time user goes straight to the canvas: they pressed "Start Creating", and the welcome page
 * would only put a second "new project" click in front of it. On web that is the editor page; the
 * desktop app keeps its home tab first and leaves a one-shot flag for it to open an editor tab.
 */
export const completeSetup = (wasFirstRun: boolean): void => {
  if (wasFirstRun && isWeb()) {
    leaveSetup(hashMap.editor);

    return;
  }

  if (wasFirstRun) storage.set('open-editor-after-setup', true);

  leaveSetup(getHomePage());
};
