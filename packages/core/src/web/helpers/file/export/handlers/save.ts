import { pipe, prop } from 'remeda';
import { sprintf } from 'sprintf-js';

import dialogCaller from '@core/app/actions/dialog-caller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import Progress from '@core/app/actions/progress-caller';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import selectionManager from '@core/app/svgedit/selection';
import { blockedBySymbolEdit } from '@core/app/svgedit/symbolDef/editMode/gate';
import { getWriterRevision } from '@core/helpers/browserCopies/draftWriter';
import { captureLocalFile, recordLocalSave } from '@core/helpers/browserCopies/localFiles';
import { getDocumentGeneration } from '@core/helpers/browserCopies/signals';
import { updateRecentFiles } from '@core/helpers/file/recentFiles';
import { getOS } from '@core/helpers/getOS';
import i18n from '@core/helpers/i18n';
import isWeb from '@core/helpers/is-web';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import { convertVariableText } from '@core/helpers/variableText';
import dialog from '@core/implementations/dialog';
import fs from '@core/implementations/fileSystem';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { generateBeamBuffer } from '../utils/beam';
import { getDefaultFileName, switchSymbolWrapper } from '../utils/common';
import { checkNounProjectElements, removeNPElementsWrapper } from '../utils/nounProject';

import { saveToCloud } from './cloud';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

const getBeamBlob = async (): Promise<Blob> =>
  pipe(
    await generateBeamBuffer(),
    (buffer) => Uint8Array.from(buffer),
    prop('buffer'),
    (arrayBuffer) => new Blob([arrayBuffer]),
  );

const WEB_SAVE_ID = 'web-save';

/**
 * Hand a copy of the scene to the browser as `${stem}.beam`. Only a failure up to the handoff is
 * visible here; the browser owns the download from then on. Resolves the handed-off bytes, or null.
 */
const downloadSceneCopy = async (stem: string, generation: number): Promise<Blob | null> => {
  const { lang } = i18n;
  const fileName = `${stem}.beam`;
  let blob: Blob;

  await Progress.openNonstopProgress({ id: WEB_SAVE_ID, message: lang.global.saving });

  try {
    if (generation !== getDocumentGeneration()) return null;

    blob = await getBeamBlob();

    if (generation !== getDocumentGeneration()) return null;

    await dialog.writeFileDialog(() => blob, lang.topmenu.file.save_scene, fileName, [
      { extensions: ['beam'], name: lang.topmenu.file.scene_files },
    ]);
  } catch (error) {
    console.error('Failed to download the scene', error);
    MessageCaller.openMessage({
      content: lang.message.file_download_failed,
      key: WEB_SAVE_ID,
      level: MessageLevel.ERROR,
    });

    return null;
  } finally {
    Progress.popById(WEB_SAVE_ID);
  }

  MessageCaller.openMessage({
    content: sprintf(lang.message.file_download_requested, fileName),
    duration: 4,
    key: WEB_SAVE_ID,
    level: MessageLevel.INFO,
  });

  return blob;
};

const saveOnWeb = async ({ askName, title }: { askName: boolean; title: string }): Promise<boolean> => {
  const generation = getDocumentGeneration();
  const isCloudDocument = currentFileManager.isCloudFile;
  const previousStem = currentFileManager.getName();
  let stem = previousStem ?? '';

  if (askName || !stem) {
    const namingRevision = currentFileManager.getRevision();
    const name = await dialogCaller.promptSceneDownloadName(title);

    if (name === null || currentFileManager.getRevision() !== namingRevision) return false;

    stem = name;
  }

  // Clearing selection can commit a pending transform. Include it in the revision we are saving.
  selectionManager.clearSelection();
  svgCanvas.removeUnusedDefs();

  // the revision being handed off; edits made after it keep their draft
  const revision = currentFileManager.getRevision();
  const handoffRevision = getWriterRevision();
  const source = captureLocalFile();
  const blob = await downloadSceneCopy(stem, generation);

  if (!blob) return false;

  // A local copy of a cloud file leaves the cloud title, link and owed edits as they are
  if (!isCloudDocument) {
    const coversCurrentEdits =
      generation === getDocumentGeneration() &&
      currentFileManager.getRevision() === revision &&
      getWriterRevision() === handoffRevision;

    if (coversCurrentEdits) {
      currentFileManager.setFileName(stem);
      currentFileManager.setHasConfirmedLocalName(true);
      currentFileManager.setHasUnsavedChanges(false, false);
    }

    // the browser copy of this download; it never decides whether the Save succeeded
    recordLocalSave({
      blob,
      isRenamed: askName && previousStem !== null && previousStem !== stem,
      name: stem,
      revision: handoffRevision,
      source,
    }).catch((error) => console.warn('Failed to keep a browser copy of the saved file', error));

    // The unsaved-changes prompt uses this result to decide whether it may replace the canvas.
    return coversCurrentEdits;
  }

  return true;
};

let webSaveInFlight: null | Promise<boolean> = null;

/** Repeated Save presses while one is naming or preparing the file join that one */
const saveOnWebOnce = (options: { askName: boolean; title: string }): Promise<boolean> => {
  if (!webSaveInFlight) {
    webSaveInFlight = saveOnWeb(options).finally(() => {
      webSaveInFlight = null;
    });
  }

  return webSaveInFlight;
};

// The scene may change while serializing it or waiting for the atomic write. Never write a
// replacement scene to the old path or clear a pending backup for work the write did not cover.
const writeDesktopScene = async (
  path: string,
  data: Buffer | string,
  revision: number,
  bindPath = false,
): Promise<boolean> => {
  if (currentFileManager.getRevision() !== revision) return false;

  await fs.writeFile(path, data);

  if (currentFileManager.getRevision() !== revision) return false;

  if (bindPath) {
    currentFileManager.setLocalFile(path);
    updateRecentFiles(path);
  }

  currentFileManager.setHasUnsavedChanges(false, false);

  return true;
};

export const saveAsFile = async (): Promise<boolean> => {
  if (blockedBySymbolEdit()) return false;

  if (isWeb()) return saveOnWebOnce({ askName: true, title: i18n.lang.topbar.menu.save_as });

  selectionManager.clearSelection();
  svgCanvas.removeUnusedDefs();

  const revision = currentFileManager.getRevision();
  const defaultFileName = getDefaultFileName();
  const langFile = i18n.lang.topmenu.file;
  const newFilePath = await dialog.showSaveDialog(
    langFile.save_scene,
    getOS() === 'Linux' ? `${defaultFileName}.beam` : defaultFileName,
    [
      { extensions: ['beam'], name: getOS() === 'MacOS' ? `${langFile.scene_files} (*.beam)` : langFile.scene_files },
      { extensions: ['*'], name: i18n.lang.topmenu.file.all_files },
    ],
  );

  if (!newFilePath || currentFileManager.getRevision() !== revision) return false;

  return writeDesktopScene(newFilePath, await generateBeamBuffer(), revision, true);
};

export const saveFile = async (): Promise<boolean> => {
  if (blockedBySymbolEdit()) return false;

  const path = currentFileManager.getPath();

  // on the web only a cloud file is saved in place; a local document is downloaded
  if (isWeb() && !(currentFileManager.isCloudFile && path)) {
    return saveOnWebOnce({
      askName: !currentFileManager.hasConfirmedLocalName,
      title: i18n.lang.topbar.menu.save_scene,
    });
  }

  if (!path) {
    return await saveAsFile();
  }

  selectionManager.clearSelection();
  svgCanvas.removeUnusedDefs();

  if (currentFileManager.isCloudFile) {
    return saveToCloud(path);
  }

  const revision = currentFileManager.getRevision();
  const extension = path.split('.').pop()?.toLowerCase();
  let output: Buffer | string;

  if (extension === 'bvg') {
    if (!(await checkNounProjectElements()) || currentFileManager.getRevision() !== revision) {
      return false;
    }

    output = await removeNPElementsWrapper(() =>
      switchSymbolWrapper(async () => {
        const revert = await convertVariableText();

        try {
          return svgCanvas.getSvgString({ includeFileNotes: true });
        } finally {
          revert?.();
        }
      }),
    );
  } else if (extension === 'beam') {
    output = await generateBeamBuffer();
  } else {
    return false;
  }

  return writeDesktopScene(path, output, revision);
};
