import { useDocumentStore } from '@core/app/stores/documentStore';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import historyUtils from '@core/app/svgedit/history/utils';
import changeWorkarea from '@core/app/svgedit/operations/changeWorkarea';
import { importBvgString } from '@core/app/svgedit/operations/import/importBvg';

import type { StarterPack } from '../types';

import { hasStarterLayers } from './document';
import { createAbortError, StarterTargetChangedError } from './errors';
import { getPackCopy } from './packs';
import { isValidStarterSvg, readBundledAsset, sha256Hex } from './starterAsset';

const undoImport = () => historyUtils.undo({ checkFocus: false, checkShortCutsScope: false });

/**
 * Loads a pack's artwork into the current document: read the bundled file, check its bytes against
 * the manifest checksum and the artwork contract, ask `canImport` once more right before touching
 * the canvas, import, and check the result. Nothing reaches the canvas before every check passed;
 * an import that turns out wrong or was canceled meanwhile is undone again.
 *
 * Resolves with the name the loaded document now has; rejects with an AbortError when canceled,
 * StarterTargetChangedError when `canImport` said no, or any other error when the asset is unusable.
 */
export const loadStarter = async (
  pack: StarterPack,
  { canImport, signal }: { canImport: () => boolean; signal: AbortSignal },
): Promise<string> => {
  const buffer = await readBundledAsset(pack.asset.path, signal);

  if ((await sha256Hex(buffer)) !== pack.asset.sha256.toLowerCase()) {
    throw new Error('Starter asset does not match its checksum');
  }

  const svg = Buffer.from(buffer).toString();

  if (!isValidStarterSvg(svg, pack.layers)) throw new Error('Starter asset breaks the artwork contract');

  if (signal.aborted) throw createAbortError();

  if (!canImport()) throw new StarterTargetChangedError();

  // the import keeps the document's work area, and hasStarterLayers wants the pack's: switch first,
  // as opening a template or an example does, and switch back if the attempt is given up
  const workareaCmd = useDocumentStore.getState().workarea === pack.model ? null : changeWorkarea(pack.model);
  const undoAttempt = () => {
    undoImport();
    workareaCmd?.unapply(undefined);
  };

  await importBvgString(svg);

  if (signal.aborted) {
    undoAttempt();
    throw createAbortError();
  }

  if (!hasStarterLayers(pack)) {
    undoAttempt();
    throw new Error('Imported starter does not have the expected layers');
  }

  const { name } = getPackCopy(pack);

  // a new document named after the project, with nothing to save yet (as an opened example is)
  currentFileManager.clear();
  currentFileManager.setFileName(name);
  currentFileManager.setHasUnsavedChanges(false);

  return name;
};
