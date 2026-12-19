import initState from '@core/app/components/beambox/RightPanel/ConfigPanel/initState';
import { useMaterialStore } from '@core/app/stores/materialStore';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { undo } from '@core/app/svgedit/history/utils';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { applyPreset, getData, writeDataLayer } from '@core/helpers/layer/layer-config-helper';

import type { SavedSample } from './library';
import { stillSaved } from './library';
import type { SampleGrid } from './session';
import { readValues, targetFor } from './session';

export const applySample = (grid: SampleGrid, saved: SavedSample) => {
  if (!grid.isCurrent()) return 'stale';

  if (!stillSaved(saved)) return 'preset_changed';

  const { material, name, values } = saved;
  const target = targetFor(grid, values);

  if (!target) return 'target_changed';

  const { group } = target;
  const batchCmd = new history.BatchCommand('Apply material test sample');

  try {
    applyPreset(group, { ...values, name }, { batchCmd });

    if (material) {
      writeDataLayer(group, 'materialId', material.materialId, { batchCmd });
      writeDataLayer(group, 'presetId', material.id, { batchCmd });
    }

    if (
      getData(group, 'configName') !== name ||
      getData(group, 'presetId') !== material?.id ||
      getData(group, 'materialId') !== material?.materialId ||
      JSON.stringify(readValues(group)) !== JSON.stringify(values)
    ) {
      batchCmd.unapply();

      return 'apply_failed';
    }
  } catch {
    batchCmd.unapply();

    return 'apply_failed';
  }

  batchCmd.onAfter = initState;
  undoManager.addCommandToHistory(batchCmd);
  eventEmitterFactory.createEventEmitter('time-estimation-button').emit('SET_ESTIMATED_TIME', null);
  initState();

  if (material) useMaterialStore.getState().pushRecent(material.materialId, material.id);

  const canUndo = () => undoManager.getLastCommand() === batchCmd;

  return {
    canUndo,
    name: target.name,
    undo: () => {
      if (canUndo()) undo({ checkFocus: false });
    },
  };
};
