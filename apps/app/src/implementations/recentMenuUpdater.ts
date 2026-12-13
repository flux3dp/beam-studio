import Alert from '@core/app/actions/alert-caller';
import AlertConstants from '@core/app/constants/alert-constants';
import { MenuEvents } from '@core/app/constants/ipcEvents';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import importBvg from '@core/app/svgedit/operations/import/importBvg';
import selectionManager from '@core/app/svgedit/selection';
import BeamFileHelper from '@core/helpers/beam-file-helper';
import { toggleUnsavedChangedDialog } from '@core/helpers/file/export';
import { updateRecentFiles } from '@core/helpers/file/recentFiles';
import { setFileInAnotherTab } from '@core/helpers/fileImportHelper';
import { isAtPage } from '@core/helpers/hashHelper';
import i18n from '@core/helpers/i18n';
import type { IRecentMenuUpdater } from '@core/interfaces/IRecentMenuUpdater';

import communicator from './communicator';
import fs from './fileSystem';
import storage from './storage';

const update = () => {
  communicator.send(MenuEvents.UpdateRecentFilesMenu);
};

const openRecentFiles = async (
  filePath: string,
  { shouldUpdate = true }: { shouldUpdate?: boolean } = {},
): Promise<void> => {
  if (!fs.exists(filePath)) {
    Alert.popUp({
      id: 'load-recent',
      message: i18n.lang.topmenu.file.path_not_exit,
      type: AlertConstants.SHOW_POPUP_ERROR,
    });
    storage.set(
      'recent_files',
      (storage.get('recent_files') || []).filter((path: string) => path !== filePath),
    );

    update();

    return;
  }

  if (isAtPage('welcome')) {
    setFileInAnotherTab({ filePath, type: 'recent' });

    return;
  }

  const res = await toggleUnsavedChangedDialog();

  if (res) {
    const revision = currentFileManager.getRevision();

    Alert.popUp({
      id: 'load-recent',
      message: i18n.lang.beambox.popup.loading_image,
    });
    try {
      const extension = filePath.split('.').pop()?.toLowerCase();

      if (extension !== 'beam' && extension !== 'bvg') return;

      const resp = await fetch(filePath.replaceAll('#', '%23'));

      if (!resp.ok) throw new Error('Could not read the recent file');

      const blob = await resp.blob();

      if (currentFileManager.getRevision() !== revision) return;

      selectionManager.clearSelection();

      const loaded = extension === 'beam' ? await BeamFileHelper.readBeam(blob as File) : await importBvg(blob);

      if (!loaded) return;

      currentFileManager.setLocalFile(filePath);
      currentFileManager.setHasUnsavedChanges(false);

      if (shouldUpdate) updateRecentFiles(filePath);
    } catch (error) {
      console.error('Opening a recent project failed', error);
      Alert.popUp({ message: i18n.lang.project_templates.open_failed, type: AlertConstants.SHOW_POPUP_ERROR });
    } finally {
      Alert.popById('load-recent');
    }
  }
};

communicator.on(MenuEvents.OpenRecentFiles, async (_evt: any, filePath: string) => openRecentFiles(filePath));

export default {
  openRecentFiles,
  update,
} as IRecentMenuUpdater;
