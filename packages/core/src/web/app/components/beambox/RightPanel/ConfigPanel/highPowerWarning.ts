import { useEffect, useMemo, useState } from 'react';

import constant from '@core/app/actions/beambox/constant';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import layerManager from '@core/app/svgedit/layer/layerManager';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import { getData } from '@core/helpers/layer/layer-config-helper';

/** Same threshold as the export confirmation in handleExportAlerts.ts: strictly above 70% */
const HIGH_POWER_THRESHOLD = 70;

export type HighPowerWarning = 'module' | 'tube' | null;

export interface HighPowerLayerInfo {
  diode?: number;
  module?: number;
  power: number;
  visible: boolean;
}

/**
 * Mirrors the export high power predicate (handleExportAlerts.ts) for the panel's inline note:
 * returns 'tube' when a visible layer above 70% (diode off) is not an infrared one,
 * 'module' when only beamo II infrared layers qualify, null otherwise
 */
export const getHighPowerWarning = (workarea: WorkAreaModel, layers: HighPowerLayerInfo[]): HighPowerWarning => {
  if (constant.highPowerModels.includes(workarea)) return null;

  const qualifying = layers.filter(
    ({ diode, power, visible }) => visible && power > HIGH_POWER_THRESHOLD && Number(diode ?? 0) !== 1,
  );

  if (qualifying.length === 0) return null;

  return qualifying.some(({ module }) => module !== LayerModule.LASER_1064) ? 'tube' : 'module';
};

const observedAttributes = ['display', 'data-strength', 'data-diode', 'data-module'];

/**
 * High power note of the Power block, re-evaluated when a selected layer's power, diode, module or
 * visibility changes. In the modal the draft values of the panel stand for its single layer.
 */
export const useHighPowerWarning = (
  type: 'default' | 'modal' | 'panel-item',
  draft: { diode?: number; module?: number; power: number },
): HighPowerWarning => {
  const workarea = useWorkarea();
  const selectedLayers = useLayerStore((state) => state.selectedLayers);
  const [layerVersion, setLayerVersion] = useState(0);

  useEffect(() => {
    const groups = selectedLayers
      .map((name) => layerManager.getLayerElementByName(name))
      .filter((group): group is SVGGElement => Boolean(group));

    if (groups.length === 0) return undefined;

    const observer = new MutationObserver(() => setLayerVersion((version) => version + 1));

    groups.forEach((group) => observer.observe(group, { attributeFilter: observedAttributes }));

    return () => observer.disconnect();
  }, [selectedLayers]);

  return useMemo(() => {
    const groups = selectedLayers
      .map((name) => layerManager.getLayerElementByName(name))
      .filter((group): group is SVGGElement => Boolean(group));
    const infos: HighPowerLayerInfo[] =
      type === 'modal'
        ? groups.slice(0, 1).map((group) => ({ ...draft, visible: group.getAttribute('display') !== 'none' }))
        : groups.map((group) => ({
            diode: getData(group, 'diode'),
            module: getData(group, 'module'),
            power: getData(group, 'power') ?? 0,
            visible: group.getAttribute('display') !== 'none',
          }));

    return getHighPowerWarning(workarea, infos);
    // layerVersion: re-read the layers after one of their observed attributes changed
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [workarea, selectedLayers, type, draft.diode, draft.module, draft.power, layerVersion]);
};
