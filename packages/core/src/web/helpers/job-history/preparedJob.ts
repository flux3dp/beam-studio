import { useDocumentStore } from '@core/app/stores/documentStore';
import { getCanvasLayerSelector } from '@core/app/svgedit/canvases/scope';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';

import type { JobLayer, PreparedJobSource } from './types';

/**
 * The enabled (visible) layers the conversion processed, bottom to top. Read from the layer groups
 * themselves, the source of truth layerManager mirrors, so the send path does not load the editor.
 */
const getProcessedLayers = (): JobLayer[] | undefined => {
  try {
    // the canvas the job was prepared from: the active one, which cannot change while a job is prepared
    const groups = document.querySelectorAll<SVGGElement>(`#svgcontent > g.layer${getCanvasLayerSelector()}`);

    if (groups.length === 0) return undefined;

    return Array.from(groups)
      .filter((group) => group.getAttribute('display') !== 'none')
      .map((group) => ({
        color: group.getAttribute('data-color') ?? '',
        // what the layer list showed: a job record keeps no canvas IDs
        name: toDisplayLayerName(group.querySelector(':scope > title')?.textContent ?? ''),
      }));
  } catch (error) {
    console.warn('Failed to read the layers of the prepared job', error);

    return undefined;
  }
};

/**
 * A stable identity of the open design: its file path or cloud file. An unsaved document has none, so
 * its sends never group with another design that happens to share the name.
 */
const getSourceKey = (): string | undefined => {
  try {
    const path = currentFileManager.getPath();

    if (!path) return undefined;

    return `${currentFileManager.isCloudFile ? 'cloud' : 'file'}:${path}`;
  } catch (error) {
    console.warn('Failed to read the path of the prepared job', error);

    return undefined;
  }
};

/**
 * Called when Go or Path Preview hands a prepared job to the Dashboard; binds what the send will record.
 * Never throws: what cannot be read is left out, the Dashboard opens as before.
 */
export const getPreparedJobSource = (kind: PreparedJobSource['kind']): PreparedJobSource => {
  try {
    return {
      kind,
      layers: getProcessedLayers(),
      rotary: Boolean(useDocumentStore.getState().rotary_mode) || undefined,
      sourceKey: getSourceKey(),
    };
  } catch (error) {
    console.warn('Failed to read the source of the prepared job', error);

    // a rotary job that cannot be told apart is still never replayed blindly
    return { kind, rotary: true };
  }
};
