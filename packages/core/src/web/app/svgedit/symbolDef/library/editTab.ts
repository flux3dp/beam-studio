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

  return enterSymbolEditMode(added.defId, undefined, {
    library: true,
    onEnd: async (applied) => {
      if (applied) {
        const data = await serializeFileSymbol(added.defId);

        if (data) {
          await symbolLibrary.put({
            content: data.name === parsed.name ? data.content : renameSymbolFile(data.content, parsed.name),
            id: libraryId,
            name: parsed.name,
            thumbnail: data.thumbnail,
          });
        }
      }

      closeThisTab();
    },
  });
};
