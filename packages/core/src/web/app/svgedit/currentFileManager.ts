import TopBarController from '@core/app/components/beambox/TopBar/contexts/TopBarController';
import { retireFreshDocument } from '@core/app/svgedit/freshDocumentStore';
import autoSaveHelper from '@core/helpers/auto-save-helper';
import { notifyDocumentReplaced } from '@core/helpers/browserCopies/signals';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { getOS } from '@core/helpers/getOS';
import type { IFile } from '@core/interfaces/IMyCloud';

class CurrentFileManager {
  isCloudFile = false;
  /**
   * Web only: the user has named this document's download once (first Save), so later Saves
   * download another copy under the same name without asking. Per document: reset whenever another
   * document is opened, created or bound to a path / cloud file.
   */
  hasConfirmedLocalName = false;
  private name: null | string = null;
  private path: null | string = null;
  private hasUnsavedChanges = false;

  getName = (): null | string => this.name;

  getPath = (): null | string => this.path;

  getHasUnsavedChanges = (): boolean => this.hasUnsavedChanges;

  setHasConfirmedLocalName = (val: boolean) => {
    this.hasConfirmedLocalName = val;
  };

  setHasUnsavedChanges = (val: boolean, shouldClearTimeEst = true) => {
    this.hasUnsavedChanges = val;

    // a changed document is no longer an untouched blank one (clearing the flag never restores it)
    if (val) retireFreshDocument();

    TopBarController.setHasUnsavedChange(val);

    if (shouldClearTimeEst) {
      const timeEstimationButtonEventEmitter = eventEmitterFactory.createEventEmitter('time-estimation-button');

      timeEstimationButtonEventEmitter.emit('SET_ESTIMATED_TIME', null);
    }

    autoSaveHelper.toggleAutoSave(val);
  };

  updateTitle = () => {
    TopBarController.updateTitle(this.name || '', this.isCloudFile);
  };

  extractFileName = (filepath: string) => {
    const splitPath = filepath.split(getOS() === 'Windows' ? '\\' : '/');
    const fileName = splitPath[splitPath.length - 1];

    return fileName.slice(0, fileName.lastIndexOf('.')).replace(':', '/');
  };

  setFileName = (fileName: string, opts: { clearPath?: boolean; extractFromPath?: boolean } = {}) => {
    const { clearPath = false, extractFromPath = false } = opts;
    const name = extractFromPath ? this.extractFileName(fileName) : fileName;

    this.name = name;
    // a named document (opened, saved, renamed) is no longer a fresh blank one
    retireFreshDocument();

    if (clearPath && !this.isCloudFile) this.path = null;

    this.updateTitle();
  };

  setLocalFile = (filepath: string) => {
    const fileName = this.extractFileName(filepath);

    this.name = fileName;
    this.path = filepath;
    this.isCloudFile = false;
    this.hasConfirmedLocalName = false;
    retireFreshDocument();
    this.updateTitle();
  };

  setCloudFile = (file: IFile) => {
    // the cloud document has replaced whatever was open (web drafts follow the document generation)
    notifyDocumentReplaced();
    this.name = file.name;
    this.path = file.uuid;
    this.isCloudFile = true;
    this.hasConfirmedLocalName = false;
    retireFreshDocument();
    this.updateTitle();
  };

  setCloudUUID = (uuid: null | string) => {
    this.path = uuid;
    this.isCloudFile = !!uuid;
    // update cloud icon
    this.updateTitle();
  };

  clear = () => {
    // a new document generation: web draft work in flight for the previous one is dropped
    notifyDocumentReplaced();
    this.name = null;
    this.path = null;
    this.isCloudFile = false;
    this.hasConfirmedLocalName = false;
    this.updateTitle();
    this.setHasUnsavedChanges(false);
  };
}

// Singleton
const currentFileManager = new CurrentFileManager();

export default currentFileManager;
