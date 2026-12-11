import { useDocumentStore } from '@core/app/stores/documentStore';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import { isFreshDocument } from '@core/app/svgedit/freshDocumentStore';
import layerManager from '@core/app/svgedit/layer/layerManager';

import type { StarterPack } from '../types';

import { getStarterLayerNames } from './packs';

/**
 * A new project nobody has touched: still fresh (no committed edit, import or open), unnamed, not
 * bound to a local or cloud file and with nothing to save. The only document the starter may load
 * into; anything else stays exactly as it is.
 */
export const isPristineDocument = (): boolean =>
  isFreshDocument() &&
  !currentFileManager.getName() &&
  !currentFileManager.getPath() &&
  !currentFileManager.isCloudFile &&
  !currentFileManager.getHasUnsavedChanges();

/** The open document's name (the example's own document keeps the name it was loaded or recognised with) */
export const getDocumentName = (): null | string => currentFileManager.getName();

/** The document's work area is the pack's model and its layers are exactly the pack's (by their names on the canvas) */
export const hasStarterLayers = (pack: StarterPack): boolean => {
  if (useDocumentStore.getState().workarea !== pack.model) return false;

  const names = layerManager.getAllLayerNames();

  const expected = getStarterLayerNames(pack);

  return names.length === expected.length && names.every((name, index) => name === expected[index]);
};

/**
 * The document is still the starter this attempt loaded: same name, no file opened or saved over
 * it, no new project since, the same work area and layers. Checked before every step that leads
 * to the machine, so a swapped document never reaches the review.
 */
export const isStarterDocument = (pack: StarterPack, starterName: null | string): boolean =>
  !!starterName &&
  currentFileManager.getName() === starterName &&
  !currentFileManager.getPath() &&
  !currentFileManager.isCloudFile &&
  !isFreshDocument() &&
  hasStarterLayers(pack);
