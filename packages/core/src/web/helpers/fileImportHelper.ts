// Add this import at the top of the file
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
import { updateRecentFiles } from '@core/helpers/file/recentFiles';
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

    progressCaller.openNonstopProgress({ id, message: i18n.lang.message.opening_in_new_tab });

    let data = importingFile;

    if (importingFile.type === 'normal') {
      const filePath = fileSystem.getPathForFile(importingFile.data);

      if (!filePath) {
        progressCaller.popById(id);
        throw new Error('Failed to load file path');
      }

      data = {
        data: {
          name: importingFile.data.name,
          path: filePath,
          type: importingFile.data.type,
        },
        type: 'path',
      };
    } else if (importingFile.type === 'recent') {
      // Update recent files storage before new tab is opened, to make the menu more responsive
      updateRecentFiles(importingFile.filePath);
    }

    const currentTabIds = tabController.getAllTabs().map((tab) => tab.id);
    const handler = () => {
      tabController.offBlurred(handler);
      progressCaller.popById(id);

      const targetTab = tabController.getAllTabs().find((tab) => !currentTabIds.includes(tab.id));

      if (targetTab) {
        communicator.send(TabEvents.ImportFileInTab, data);
      }
    };

    tabController.onBlurred(handler);
    tabController.addNewTab();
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
    .with({ type: 'path' }, async (importingFile) => {
      const data = importingFile.data;
      const fileContent = fileSystem.readFile(data.path);
      const file = new File([fileContent], data.name, data);

      (file as any).path = data.path;

      await svgEditor.handleFile(file);
    })
    .with({ type: 'cloud' }, async (importingFile) => {
      await cloudFile.openFile(importingFile.file, importingFile.account);
    })
    .with({ type: 'recent' }, async (importingFile) => {
      // Not updating recent files when trigger by home page
      await recentMenuUpdater.openRecentFiles(importingFile.filePath, { shouldUpdate: false });
    })
    .with({ type: 'example' }, async (importingFile) => {
      await loadExampleFile(importingFile.key);
    })
    .with({ type: 'template' }, async (importingFile) => {
      await openTemplateInCurrentTab(importingFile.request);
    })
    .with({ type: 'browser-copy' }, async ({ id, kind, revision }) => {
      // the editor holds nothing yet: no unsaved-changes question
      await openBrowserCopy({ id, kind, revision }, { askUnsaved: false });
    })
    .with({ type: 'open' }, async (importingFile) => {
      const { filePath } = importingFile;
      const fileName = path.basename(filePath);
      const fileContent = fileSystem.readFile(filePath);

      if (fileContent) {
        const file = new File([fileContent], fileName);

        // Storing the path on the file object is useful for other parts of the app
        (file as any).path = filePath;
        await svgEditor.handleFile(file);
      }
    })
    .otherwise(() => {});
};
