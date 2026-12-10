import { toggleUnsavedChangedDialog } from '@core/helpers/file/export';
import { hashMap } from '@core/helpers/hashHelper';

import loadEditorMachineSetup from './loadEditorMachineSetup';

const isInEditor = (): boolean => window.location.hash.split('?')[0] === hashMap.editor;

/**
 * Leave for the full-page setup, as adding a machine always did: the unsaved-changes question first,
 * because the page is left. `hash` names the setup page to start on.
 */
export const openRoutedSetup = async (hash: string = hashMap.machineSetup): Promise<void> => {
  if (await toggleUnsavedChangedDialog()) window.location.hash = hash;
};

/**
 * Machines → Add Machine… and every "add a machine" link. In the editor the setup opens over the drawing,
 * which stays as it is (no save question, no reload); elsewhere (the welcome page) it is the full-page setup.
 * The dialog is loaded on first use: it brings the setup pages with it.
 */
export const openMachineSetup = async (): Promise<void> => {
  if (!isInEditor()) {
    await openRoutedSetup();

    return;
  }

  const { showEditorMachineSetup } = await loadEditorMachineSetup();

  showEditorMachineSetup();
};

export default openMachineSetup;
