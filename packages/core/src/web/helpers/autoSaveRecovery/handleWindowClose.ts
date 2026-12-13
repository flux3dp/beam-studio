import { MiscEvents } from '@core/app/constants/ipcEvents';
import autoSaveHelper from '@core/helpers/auto-save-helper';
import { toggleUnsavedChangedDialog } from '@core/helpers/file/export';
import communicator from '@core/implementations/communicator';

/**
 * Desktop: the main process asks this tab whether it may close (the tab's close button, the window
 * closing, the app quitting — `MiscEvents.WindowClose` from apps/app/src/node/tabManager.ts). The
 * reply also ends a cancelled request, so a later Close Tab cannot resume a cancelled Quit.
 *
 * A tab that closes this way was closed normally, also when the answer was Don't Save: its
 * auto-save backup is not work to recover at the next launch. A tab that never gets here (crash,
 * power cut, force quit) keeps its entry.
 */
export const handleWindowClose = async (): Promise<void> => {
  const canClose = await toggleUnsavedChangedDialog();

  // Retire both the indexed backup and any write still in flight before main closes the renderer.
  if (canClose) autoSaveHelper.toggleAutoSave(false);

  communicator.send(MiscEvents.CloseReply, canClose);
};

export default handleWindowClose;
