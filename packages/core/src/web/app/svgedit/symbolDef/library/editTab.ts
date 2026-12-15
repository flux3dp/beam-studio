import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import tabController from '@core/app/actions/tabController';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import i18n from '@core/helpers/i18n';
import isWeb from '@core/helpers/is-web';
import symbolLibrary from '@core/implementations/symbolLibrary';

import { enterSymbolEditMode } from '../editMode/session';

import { addSymbolFileToDocument } from './addToDocument';
import { LIBRARY_EDIT_PARAM } from './constants';
import { parseSymbolFile, renameSymbolFile, serializeFileSymbol } from './symbolFile';

const closeThisTab = (): void => {
  currentFileManager.setHasUnsavedChanges(false);

  if (isWeb()) {
    window.close();

    // still open when the page was not opened by the app: a reload must not edit again
    const { hash, pathname, search } = window.location;

    window.history.replaceState(null, '', `${pathname}${search}${hash.split('?')[0]}`);
  } else {
    const id = tabController.getCurrentId();

    if (id !== null) tabController.closeTab(id);
  }
};

/**
 * Opens a library symbol for editing in a new tab (docs/prd/symbol.md S10). The tab holds a new
 * document, so it needs nothing from this one.
 */
export const openLibrarySymbolEditor = async (libraryId: string): Promise<void> => {
  if (isWeb()) {
    window.open(`${window.location.pathname}#/studio/beambox?${LIBRARY_EDIT_PARAM}=${encodeURIComponent(libraryId)}`);

    return;
  }

  const { setFileInAnotherTab } = await import('@core/helpers/fileImportHelper');

  await setFileInAnotherTab({ id: libraryId, type: 'symbol-library' });
};

/**
 * In the new tab: lays the library symbol out in the empty document, with its layers made from the
 * parameters it was saved with, and enters the edit mode. Applying writes it back to the library and
 * closes the tab; cancelling closes the tab.
 */
export const enterLibrarySymbolEdit = async (libraryId: string): Promise<boolean> => {
  const content = await symbolLibrary.get(libraryId);
  const parsed = content === null ? null : parseSymbolFile(content);

  if (!parsed) {
    alertCaller.popUpError({ message: i18n.lang.symbol.invalid_file });

    return false;
  }

  const added = await addSymbolFileToDocument(parsed, { adoptLayers: true });

  if (!added) return false;

  currentFileManager.setHasUnsavedChanges(false);

  /**
   * Writes the applied symbol back to the library and closes the tab. A failure (the disk or the
   * browser storage refusing the write) keeps the tab open with the applied symbol and asks: retry,
   * or close without saving. A thumbnail that cannot render is no failure: the symbol is saved
   * without one and the drawer shows a placeholder.
   */
  const writeBack = async (): Promise<boolean> => {
    try {
      const data = await serializeFileSymbol(added.defId);

      if (!data) throw new Error(`symbol ${added.defId} is missing`);

      // the name the library has now: the symbol may have been renamed in another tab meanwhile. One
      // deleted there is written again, as the user asked for this edit to be kept
      const name = (await symbolLibrary.list()).find(({ id }) => id === libraryId)?.name ?? parsed.name;

      await symbolLibrary.put({
        content: data.name === name ? data.content : renameSymbolFile(data.content, name),
        id: libraryId,
        name,
        thumbnail: data.thumbnail,
      });
    } catch (error) {
      console.error('Failed to write the symbol back to the library', error);
      alertCaller.popUpError({
        buttonLabels: [i18n.lang.alert.retry, i18n.lang.symbol.close_without_saving],
        callbacks: [() => void writeBack(), closeThisTab],
        id: 'symbol-library-write-failed',
        message: sprintf(i18n.lang.symbol.library_write_failed, error instanceof Error ? error.message : String(error)),
        primaryButtonIndex: 0,
      });

      // not saved: a page that is being left (home button, reload) has to stay for the answer
      return false;
    }

    closeThisTab();

    return true;
  };

  return enterSymbolEditMode(added.defId, undefined, {
    library: true,
    onEnd: async (applied) => {
      if (applied) return writeBack();

      closeThisTab();

      return true;
    },
  });
};
