import path from 'path';

import { match } from 'ts-pattern';

import alertCaller from '@core/app/actions/alert-caller';
import progressCaller from '@core/app/actions/progress-caller';
import tabController from '@core/app/actions/tabController';
import { hasRoomForProject, TabEvents } from '@core/app/constants/ipcEvents';
import { retireFreshDocument } from '@core/app/svgedit/freshDocumentStore';
import cloudFile from '@core/helpers/api/cloudFile';
import type { BrowserCopyRequest } from '@core/helpers/browserCopies/openCopy';
import { openBrowserCopy } from '@core/helpers/browserCopies/openCopy';
import { showBeamOpenFailure } from '@core/helpers/file/showBeamOpenFailure';
import { hashMap } from '@core/helpers/hashHelper';
import i18n from '@core/helpers/i18n';
import isWeb from '@core/helpers/is-web';
import type { ExampleFileKey } from '@core/helpers/menubar/exampleFiles';
import { loadExampleFile } from '@core/helpers/menubar/exampleFiles';
import { openTemplateInCurrentTab } from '@core/helpers/projectTemplates/openTemplate';
import type { TemplateLaunchRequest } from '@core/helpers/projectTemplates/types';
import { waitForSVGEditor } from '@core/helpers/svg-editor-helper';
import communicator from '@core/implementations/communicator';
import fileSystem from '@core/implementations/fileSystem';
import recentMenuUpdater from '@core/implementations/recentMenuUpdater';
import type { IFile } from '@core/interfaces/IMyCloud';

type FileMeta = {
  name: string;
  path: string;
  type: string;
};

export type FileData =
  // web: a draft or recent copy kept in this browser, by record id (see helpers/browserCopies)
  | (BrowserCopyRequest & { type: 'browser-copy' })
  | { account: string; file: IFile; type: 'cloud' }
  | { data: File; type: 'normal' }
  | { data: FileMeta; type: 'path' }
  | { filePath: string; type: 'open' }
  | { filePath: string; type: 'recent' }
  // Add a new type for opening files from a path
  // A library symbol to edit in a separate tab
  | { id: string; type: 'symbol-library' }
  | { key: ExampleFileKey; type: 'example' }
  // A project template catalog item, by id only; null when a browser tab's address carried a malformed one
  | { request: null | TemplateLaunchRequest; type: 'template' };

const id = 'import-file-in-another-tab';

export const checkTabCount = (): boolean => {
  if (isWeb()) {
    return true;
  } else {
    const tabs = tabController.getAllTabs();

    if (hasRoomForProject(tabs)) {
      return true;
    }

    alertCaller.popUp({ message: i18n.lang.beambox.popup.reach_tab_count_limit });

    return false;
  }
};

export const setFileInAnotherTab = async (importingFile: FileData): Promise<void> => {
  if (isWeb()) {
    window.importingFile = importingFile;
    window.location.hash = hashMap.editor;
  } else {
    if (!checkTabCount()) return;

    progressCaller.openNonstopProgress({ id, message: i18n.lang.message.opening_in_new_tab, showTips: true });

    try {
      let data = importingFile;

      if (importingFile.type === 'normal') {
        const filePath = fileSystem.getPathForFile(importingFile.data);

        if (!filePath) {
          alertCaller.popUp({ message: i18n.lang.project_templates.open_failed });

          return;
        }

        data = {
          data: {
            name: importingFile.data.name,
            path: filePath,
            type: importingFile.data.type,
          },
          type: 'path',
        };
      }

      const delivered = await communicator.invoke(TabEvents.ImportFileInTab, data);

      if (!delivered && checkTabCount()) alertCaller.popUp({ message: i18n.lang.project_templates.open_failed });
    } catch (error) {
      console.error('Could not open a project in another tab', error);
      alertCaller.popUp({ message: i18n.lang.project_templates.open_failed });
    } finally {
      progressCaller.popById(id);
    }
  }
};

// A file selected in another renderer can disappear before this editor finishes starting.
const readNativeFile = ({ name, path: filePath, type }: FileMeta): File | null => {
  try {
    const content = fileSystem.readFile(filePath);
    const bytes = typeof content === 'string' ? content : new Uint8Array(content);

    return Object.assign(new File([bytes], name, { type }), { path: filePath });
  } catch (error) {
    console.error('Could not read the project in its new tab', error);

    if (/\.beam$/i.test(filePath)) showBeamOpenFailure('unreadable');
    else alertCaller.popUp({ message: i18n.lang.project_templates.open_failed });

    return null;
  }
};

export const importFileInCurrentTab = async (importingFile: FileData): Promise<void> => {
  // the editor page has just mounted: load nothing until its canvas is built and every module holds it
  const { Editor: svgEditor } = await waitForSVGEditor();

  // the tab exists to show this file: no empty canvas hint while it loads
  retireFreshDocument();

  // TODO: this function cannot handle svg file correctly, which `type` equals ''
  await match(importingFile)
    .with({ type: 'normal' }, async (importingFile) => {
      await svgEditor.handleFile(importingFile.data);
    })
    .with({ type: 'path' }, { type: 'open' }, async (request) => {
      const file = readNativeFile(
        request.type === 'path'
          ? request.data
          : { name: path.basename(request.filePath), path: request.filePath, type: '' },
      );

      if (file) await svgEditor.handleFile(file);
    })
    .with({ type: 'cloud' }, async (importingFile) => {
      await cloudFile.openFile(importingFile.file, importingFile.account);
    })
    .with({ type: 'recent' }, async (importingFile) => {
      // Only the reader knows whether opening the recent file actually succeeded.
      await recentMenuUpdater.openRecentFiles(importingFile.filePath);
    })
    .with({ type: 'example' }, async (importingFile) => {
      await loadExampleFile(importingFile.key);
    })
    .with({ type: 'symbol-library' }, async ({ id }) => {
      const { enterLibrarySymbolEdit } = await import('@core/app/svgedit/symbolDef/library/editTab');

      await enterLibrarySymbolEdit(id);
    })
    .with({ type: 'template' }, async (importingFile) => {
      await openTemplateInCurrentTab(importingFile.request);
    })
    .with({ type: 'browser-copy' }, async ({ id, kind, revision }) => {
      // the editor holds nothing yet: no unsaved-changes question
      await openBrowserCopy({ id, kind, revision }, { askUnsaved: false });
    })
    .exhaustive();
};
