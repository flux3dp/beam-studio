import { MiscEvents } from '@core/app/constants/ipcEvents';
import { toggleUnsavedChangedDialog } from '@core/helpers/file/export';
import communicator from '@core/implementations/communicator';

import { forgetOwnBackup } from './pendingBackups';

/**
 * Desktop: the main process asks this tab whether it may close (the tab's close button, the window
 * closing, the app quitting — `MiscEvents.WindowClose` from apps/app/src/node/tabManager.ts). The
 * user answers the unsaved-changes question if there is one; only a yes is replied.
 *
 * A tab that closes this way was closed normally, also when the answer was Don't Save: its
 * auto-save backup is not work to recover at the next launch. A tab that never gets here (crash,
 * power cut, force quit) keeps its entry.
 */
export const handleWindowClose = async (): Promise<void> => {
  const canClose = await toggleUnsavedChangedDialog();

  if (!canClose) return;

  forgetOwnBackup();
  communicator.send(MiscEvents.CloseReply, true);
};

export default handleWindowClose;
