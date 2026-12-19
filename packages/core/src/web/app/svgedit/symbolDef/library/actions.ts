import JSZip from 'jszip';
import { sprintf } from 'sprintf-js';
import { v4 as uuid } from 'uuid';

import alertCaller from '@core/app/actions/alert-caller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import alertConstants from '@core/app/constants/alert-constants';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import i18n from '@core/helpers/i18n';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import dialog from '@core/implementations/dialog';
import symbolLibrary from '@core/implementations/symbolLibrary';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { insertSymbolInstance, selectInstanceParts } from '../fileSymbols';
import { escapeHtml } from '../utils/escapeHtml';

import { addSymbolFileToDocument } from './addToDocument';
import { parseSymbolFile, renameSymbolFile, serializeFileSymbol, SYMBOL_FILE_EXTENSION } from './symbolFile';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

export const confirm = (message: string): Promise<boolean> =>
  new Promise((resolve) => {
    alertCaller.popUp({
      buttonType: alertConstants.CONFIRM_CANCEL,
      message,
      onCancel: () => resolve(false),
      onConfirm: () => resolve(true),
    });
  });

const showMessage = (content: string, level = MessageLevel.SUCCESS) =>
  MessageCaller.openMessage({ content, duration: 3, level });

/** `name`, or `name N` with the smallest free N >= 2. */
const getUniqueName = (name: string, isTaken: (candidate: string) => boolean): string => {
  if (!isTaken(name)) return name;

  for (let n = 2; ; n += 1) {
    if (!isTaken(`${name} ${n}`)) return `${name} ${n}`;
  }
};

/**
 * Places the symbol of a symbol file on the canvas (docs/prd/symbol.md S9): the definition is copied
 * in, an instance is placed at the view center and selected, all as one step of the history.
 */
export const insertSymbolFile = async (content: string): Promise<boolean> => {
  // nothing is added to an inner engraving document, not even the definition (§4.1 S1)
  if (isInnerEngravingActive()) return false;

  const parsed = parseSymbolFile(content);

  if (!parsed) {
    alertCaller.popUpError({ message: i18n.lang.symbol.invalid_file });

    return false;
  }

  const added = await addSymbolFileToDocument(parsed, { forPlacement: true });

  if (!added) return false;

  const placed = insertSymbolInstance(added.defId);

  if (!placed) {
    // Placement can still become unavailable while a replacement is pending.
    added.cmd.unapply(undefined);
    layerManager.resync();

    return false;
  }

  const batchCmd = new history.BatchCommand('Insert Symbol');

  batchCmd.addSubCommand(added.cmd);
  batchCmd.addSubCommand(placed.cmd);
  undoManager.addCommandToHistory(batchCmd);
  selectInstanceParts(placed.parts);
  svgCanvas?.call('changed', placed.parts);

  return true;
};

export const insertLibrarySymbol = async (libraryId: string): Promise<boolean> => {
  const content = await symbolLibrary.get(libraryId);

  if (content === null) return false;

  return insertSymbolFile(content);
};

/** Adds a copy of a symbol of this file to the library (docs/prd/symbol.md S8) */
export const addFileSymbolToLibrary = async (defId: string): Promise<boolean> => {
  try {
    const data = await serializeFileSymbol(defId);

    if (!data) return false;

    const used = new Set((await symbolLibrary.list()).map(({ name }) => name));
    const name = getUniqueName(data.name, (candidate) => used.has(candidate));
    const content = name === data.name ? data.content : renameSymbolFile(data.content, name);

    await symbolLibrary.put({ content, id: uuid(), name, thumbnail: data.thumbnail });
    showMessage(sprintf(i18n.lang.symbol.added_to_library, name));

    return true;
  } catch (error) {
    const reason = escapeHtml(error instanceof Error ? error.message : String(error));

    alertCaller.popUpError({ message: sprintf(i18n.lang.symbol.library_write_failed, reason) });

    return false;
  }
};

export const deleteLibrarySymbol = async (libraryId: string, name: string): Promise<boolean> => {
  if (!(await confirm(sprintf(i18n.lang.symbol.library_delete_confirm, escapeHtml(name))))) return false;

  await symbolLibrary.remove(libraryId);

  return true;
};

export const renameLibrarySymbol = async (libraryId: string, name: string): Promise<void> => {
  const trimmed = name.trim();

  if (!trimmed) return;

  const others = (await symbolLibrary.list()).filter(({ id }) => id !== libraryId);
  const used = new Set(others.map(({ name: otherName }) => otherName));

  await symbolLibrary.rename(
    libraryId,
    getUniqueName(trimmed, (candidate) => used.has(candidate)),
  );
};

export type SymbolSource = { id: string; kind: 'file' } | { id: string; kind: 'library' };

interface NamedContent {
  content: string;
  name: string;
}

const readSource = async (source: SymbolSource): Promise<NamedContent | null> => {
  if (source.kind === 'file') {
    const data = await serializeFileSymbol(source.id);

    return data && { content: data.content, name: data.name };
  }

  const content = await symbolLibrary.get(source.id);
  const parsed = content === null ? null : parseSymbolFile(content);

  return parsed && { content: content!, name: parsed.name };
};

/** a file name the common file systems accept */
const toFileName = (name: string): string => name.replace(/[\\/:*?"<>|]/g, '_').trim() || 'symbol';

/**
 * Exports symbols (docs/prd/symbol.md S11): one symbol as a symbol file, several as a zip holding a
 * symbol file each. The layer parameters of the symbols of this file come from the canvas.
 */
export const exportSymbols = async (sources: SymbolSource[]): Promise<void> => {
  const results: Array<NamedContent | null> = await Promise.all(sources.map(readSource)).catch(() => []);
  const items = results.filter((item): item is NamedContent => item !== null);

  const t = i18n.lang.symbol;

  // Do not present a partial archive (or a single file) as the user's whole selection.
  if (items.length !== sources.length) {
    alertCaller.popUpError({ message: t.invalid_file });

    return;
  }

  if (!items.length) return;

  if (items.length === 1) {
    const [{ content, name }] = items;

    await dialog.writeFileDialog(() => content, t.export_symbols, `${toFileName(name)}.${SYMBOL_FILE_EXTENSION}`, [
      { extensions: [SYMBOL_FILE_EXTENSION], name: t.symbol_file },
    ]);

    return;
  }

  const zip = new JSZip();
  const used = new Set<string>();

  // The archive may be unpacked on a volume with case-insensitive, normalized filenames.
  const fileKey = (name: string) => name.normalize().toLowerCase();

  items.forEach(({ content, name }) => {
    const fileName = getUniqueName(toFileName(name), (candidate) => used.has(fileKey(candidate)));

    used.add(fileKey(fileName));
    zip.file(`${fileName}.${SYMBOL_FILE_EXTENSION}`, content);
  });

  await dialog.writeFileDialog(() => zip.generateAsync({ type: 'blob' }), t.export_symbols, 'Symbols.zip', [
    { extensions: ['zip'], name: 'zip' },
  ]);
};

/** A file to import: its name for the report, and its bytes */
export interface ImportSource {
  data: ArrayBuffer;
  name: string;
}

const isZip = (data: ArrayBuffer): boolean => {
  const head = new Uint8Array(data.slice(0, 4));

  return head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
};

/** The symbol files in `sources`, opening zips (at any depth) on the way */
const expandSources = async (sources: ImportSource[]): Promise<Array<{ name: string; text: string }>> => {
  const files: Array<{ name: string; text: string }> = [];

  for (const { data, name } of sources) {
    if (isZip(data)) {
      try {
        const zip = await JSZip.loadAsync(data);
        const entries = Object.values(zip.files).filter(
          (entry) => !entry.dir && entry.name.toLowerCase().endsWith(`.${SYMBOL_FILE_EXTENSION}`),
        );

        for (const entry of entries) {
          const path = `${name}/${entry.name}`;

          try {
            files.push({ name: path, text: await entry.async('string') });
          } catch {
            files.push({ name: path, text: '' });
          }
        }
      } catch {
        files.push({ name, text: '' });
      }
    } else {
      files.push({ name, text: new TextDecoder().decode(data) });
    }
  }

  return files;
};

/**
 * Adds the symbols in `sources` (symbol files and zips; a folder comes as its files) to the library
 * (docs/prd/symbol.md S11). Broken or unsupported files are listed; the rest are imported, renamed
 * when the name is taken.
 *
 * @returns the number of symbols imported
 */
export const importSymbolSources = async (sources: ImportSource[]): Promise<number> => {
  const t = i18n.lang.symbol;
  const files = await expandSources(sources);

  if (!files.length) {
    alertCaller.popUp({ message: t.import_none_found });

    return 0;
  }

  const used = new Set((await symbolLibrary.list()).map(({ name }) => name));
  const failed: string[] = [];
  let imported = 0;

  for (const { name: fileName, text } of files) {
    const parsed = text ? parseSymbolFile(text) : null;

    if (!parsed) {
      failed.push(fileName);
      continue;
    }

    const baseName =
      parsed.name.trim() ||
      fileName
        .split(/[\\/]/)
        .pop()!
        .replace(/\.bsym$/i, '')
        .trim();

    if (!baseName) {
      failed.push(fileName);
      continue;
    }

    const name = getUniqueName(baseName, (candidate) => used.has(candidate));

    used.add(name);
    await symbolLibrary.put({
      content: name === parsed.name ? text : renameSymbolFile(text, name),
      id: uuid(),
      name,
      thumbnail: parsed.thumbnail,
    });
    imported += 1;
  }

  if (failed.length) {
    alertCaller.popUp({ message: sprintf(t.import_failed, imported, failed.map(escapeHtml).join('\n')) });
  } else if (imported) {
    showMessage(sprintf(t.imported, imported));
  }

  return imported;
};
