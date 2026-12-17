import { dialog } from '@electron/remote';
import writeFileAtomic from 'write-file-atomic';

import alertCaller from '@core/app/actions/alert-caller';
import { showBeamOpenFailure } from '@core/helpers/file/showBeamOpenFailure';
import i18n from '@core/helpers/i18n';
import type { DialogFilter, IDialog, OpenDialogProperties } from '@core/interfaces/IDialog';

import fileSystem from './fileSystem';

const showSaveDialog = async (
  title?: string,
  defaultPath?: string,
  filters?: DialogFilter[],
): Promise<null | string | undefined> => {
  const { canceled, filePath } = await dialog.showSaveDialog({
    defaultPath,
    filters,
    title,
  });

  return canceled ? null : filePath;
};

const showOpenDialog = async (options: {
  defaultPath?: string;
  filters?: DialogFilter[];
  properties?: OpenDialogProperties[];
}): Promise<{
  canceled: boolean;
  filePaths: string[];
}> => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    ...options,
    properties: !options.properties ? ['openFile'] : options.properties,
  });

  return Promise.resolve({
    canceled,
    filePaths,
  });
};

const readFile = async (filePath: string, name = filePath): Promise<File | null> => {
  try {
    const resp = await fetch(fileSystem.getFileURL(filePath));

    if (!resp.ok) throw new Error('Could not read the selected file');

    const fileBlob = await resp.blob();
    const file = new File([fileBlob], name, { type: fileBlob.type });

    Object.defineProperty(file, 'path', { value: filePath });

    return file;
  } catch (error) {
    console.error('Could not open the selected file', error);

    if (/\.beam$/i.test(filePath)) showBeamOpenFailure('unreadable');
    else alertCaller.popUpError({ message: i18n.lang.welcome_page.recent_file_unavailable });

    return null;
  }
};

export default {
  async getFileFromDialog(options: {
    defaultPath?: string;
    filters?: DialogFilter[];
    properties?: OpenDialogProperties[];
  }): Promise<File | null> {
    const { canceled, filePaths } = await dialog.showOpenDialog(options);

    if (canceled || !filePaths?.length) return null;

    return readFile(filePaths[0]);
  },
  async getFilesFromDialog({ filters }) {
    const { canceled, filePaths } = await showOpenDialog({ filters, properties: ['openFile', 'multiSelections'] });
    const files: File[] = [];

    if (canceled) return [];

    // Preserve the native order for tie-breaking. Never turn a failed batch into a single project open.
    for (const path of filePaths) {
      const file = await readFile(path, path.split(/[/\\]/).pop());

      if (!file) return [];

      files.push(file);
    }

    return files;
  },
  showOpenDialog,
  showSaveDialog,
  async writeFileDialog(
    getContent: () => Blob | Promise<Blob | string> | string,
    title?: string,
    defaultPath?: string,
    filters?: DialogFilter[],
  ): Promise<null | string> {
    const targetPath = await showSaveDialog(title, defaultPath, filters);

    if (targetPath) {
      const content = await getContent();

      if (typeof content === 'string') {
        await writeFileAtomic(targetPath, content);
      } else {
        const arrBuf = await content.arrayBuffer();
        const buf = Buffer.from(arrBuf);

        await writeFileAtomic(targetPath, buf);
      }

      return targetPath;
    }

    return null;
  },
} as IDialog;
