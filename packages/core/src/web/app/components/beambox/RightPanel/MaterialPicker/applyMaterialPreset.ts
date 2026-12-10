import initState from '@core/app/components/beambox/RightPanel/ConfigPanel/initState';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { doesLayerContainFill, isCutPreset, showCutLayerFillAlert } from '@core/helpers/layer/check-cut-layer-fill';
import { applyPreset } from '@core/helpers/layer/layer-config-helper';
import type { Preset } from '@core/interfaces/ILayerConfig';

export type ApplyResult = 'applied' | 'failed' | 'target_missing';

/**
 * Writes a preset to every target layer as one undo step, the preset name included, after checking
 * that every target still exists: either all layers change or none does. A write that throws is
 * rolled back. Clears the time estimate, re-reads the panel and keeps the cut-with-fill advisory of
 * the preset list.
 */
export const applyMaterialPreset = (layerNames: string[], preset: Preset): ApplyResult => {
  const layers = layerNames.map((name) => layerManager.getLayerElementByName(name));

  if (layers.length === 0 || layers.some((layer) => !layer)) return 'target_missing';

  const batchCmd = new history.BatchCommand('Change layer preset');

  try {
    layers.forEach((layer) => applyPreset(layer!, preset, { batchCmd }));
  } catch (error) {
    console.error('Failed to apply the preset', error);
    batchCmd.unapply();
    initState();

    return 'failed';
  }

  batchCmd.onAfter = initState;
  undoManager.addCommandToHistory(batchCmd);
  eventEmitterFactory.createEventEmitter('time-estimation-button').emit('SET_ESTIMATED_TIME', null);
  initState();

  if (preset.isDefault && isCutPreset(preset.key) && layers.some((layer) => doesLayerContainFill(layer!))) {
    showCutLayerFillAlert();
  }

  return 'applied';
};
