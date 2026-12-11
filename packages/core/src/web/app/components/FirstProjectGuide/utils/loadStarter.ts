import { useDocumentStore } from '@core/app/stores/documentStore';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import changeWorkarea from '@core/app/svgedit/operations/changeWorkarea';
import { importBvgString } from '@core/app/svgedit/operations/import/importBvg';
import workareaManager from '@core/app/svgedit/workarea';

import type { StarterPack } from '../types';

import { hasStarterLayers } from './document';
import { createAbortError, StarterTargetChangedError } from './errors';
import { getPackCopy, getStarterLayerNames } from './packs';
import type { StarterScene } from './scene';
import { verifyStarterScene } from './scene';
import { checkRasterStarterSvg, isValidStarterSvg, readBundledAsset, sha256Hex } from './starterAsset';

const escapeXml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export interface LoadedStarter {
  /** the name the new document got */
  name: string;
  /** a raster pack's imported scene, the baseline later edits are compared with; null for a vector pack */
  scene: null | StarterScene;
}

interface LoadStarterOptions {
  /** asked right before the canvas is touched: the attempt, its machine and the new project still hold */
  canImport: () => boolean;
  /** asked again once the import is done: the attempt and its machine still hold */
  isCurrent?: () => boolean;
  signal: AbortSignal;
}

/**
 * Loads a pack's artwork into the current document: read the bundled file, check its bytes against
 * the manifest checksum and the pack's contract (vector, or the raster rules of a `bm2-example-raster`
 * pack), ask `canImport` once more right before touching the canvas, then import. The work-area
 * switch and the import are one command owned by this attempt: it reaches the undo history only
 * when everything held, and anything else (an import that reports false or throws, a cancel, a
 * scene that does not match the pack) takes back exactly that command, never another edit.
 *
 * Resolves with the new document's name (and a raster pack's scene); rejects with an AbortError
 * when canceled, StarterTargetChangedError when the attempt or its target changed, or any other
 * error when the asset is unusable.
 */
export const loadStarter = async (
  pack: StarterPack,
  { canImport, isCurrent = () => true, signal }: LoadStarterOptions,
): Promise<LoadedStarter> => {
  const buffer = await readBundledAsset(pack.asset.path, signal);

  if ((await sha256Hex(buffer)) !== pack.asset.sha256.toLowerCase()) {
    throw new Error('Starter asset does not match its checksum');
  }

  const svg = Buffer.from(buffer).toString();
  const isValid = pack.artwork ? await checkRasterStarterSvg(svg, pack) : isValidStarterSvg(svg, pack.layers);

  if (!isValid) throw new Error('Starter asset breaks the artwork contract');

  if (signal.aborted) throw createAbortError();

  if (!canImport()) throw new StarterTargetChangedError();

  // the canvas names the layers in the user's language, as an opened example does: renamed in the
  // checked text, so the import (one command) brings the localized names and the bytes stay checked
  const localized = getStarterLayerNames(pack).reduce(
    (text, name, index) => text.replace(`<title>${pack.layers[index]}</title>`, `<title>${escapeXml(name)}</title>`),
    svg,
  );

  // the import keeps the document's work area, and the starter needs the pack's: switch first, as
  // opening a template or an example does, inside the same command
  const command = new history.BatchCommand('Open the first project');

  if (useDocumentStore.getState().workarea !== pack.model) command.addSubCommand(changeWorkarea(pack.model));

  const giveUp = (error: Error): never => {
    if (!command.isEmpty()) command.unapply();

    throw error;
  };

  let isApplied = false;

  try {
    isApplied = await importBvgString(localized, { parentCmd: command });
  } catch (error) {
    giveUp(error instanceof Error ? error : new Error(String(error)));
  }

  if (!isApplied) giveUp(new Error('Starter import was not applied'));

  if (signal.aborted) giveUp(createAbortError());

  if (!hasStarterLayers(pack)) giveUp(new Error('Imported starter does not have the expected layers'));

  let scene: null | StarterScene = null;

  if (pack.artwork) {
    scene = await verifyStarterScene(pack);

    if (!scene) giveUp(new Error('Imported starter does not match its recipe'));
  }

  if (signal.aborted) giveUp(createAbortError());

  if (!isCurrent()) giveUp(new StarterTargetChangedError());

  // one undo step, the example and its work area together
  undoManager.addCommandToHistory(command);
  // an import under a parent command leaves the view alone; show the new document as an opened file does
  workareaManager.resetView();

  const { name } = getPackCopy(pack);

  // a new document named after the project, with nothing to save yet (as an opened example is)
  currentFileManager.clear();
  currentFileManager.setFileName(name);
  currentFileManager.setHasUnsavedChanges(false);

  return { name, scene };
};
