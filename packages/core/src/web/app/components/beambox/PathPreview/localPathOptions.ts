import { promarkModels } from '@core/app/actions/beambox/constant';
import type { PreviewProgress } from '@core/app/actions/beambox/export/parserOperation';
import { getAddOnInfo } from '@core/app/constants/addOn';
import { getWorkarea, type WorkAreaModel } from '@core/app/constants/workarea-constants';
import { useCurveEngravingStore } from '@core/app/stores/curveEngravingStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import isDev from '@core/helpers/is-dev';
import storage from '@core/implementations/storage';

import type { LayerOptions } from './localVectors';

// Mirrors the flat-job inputs of getExportOpt without opening device connections
// or requesting origin coordinates. Never show a partial, uncorrected special job.
export function localPathOptions(model: WorkAreaModel): LayerOptions {
  const doc = useDocumentStore.getState();
  const prefs = useGlobalPreferenceStore.getState();
  const area = getWorkarea(model);
  const addons = getAddOnInfo(model);

  if (
    promarkModels.has(model) ||
    (doc.rotary_mode && addons.rotary) ||
    (doc['auto-feeder'] && addons.autoFeeder) ||
    (doc['enable-job-origin'] && addons.jobOrigin) ||
    useCurveEngravingStore.getState().hasData ||
    doc['pass-through'] ||
    doc.borderless ||
    doc['enable-diode']
  ) {
    throw new DOMException('Requires machine coordinates', 'NotSupportedError');
  }

  const travel = isDev() ? Number(localStorage.getItem('path_travel_speed')) / 60 : 0;

  return {
    compensateInk: !isDev() || prefs['multipass-compensation'],
    customBacklash: isDev() && prefs['enable-custom-backlash'],
    defaultDpi: prefs.engrave_dpi,
    loopMm: Number(storage.get('loop_compensation') || 0),
    minSpeed: area.minSpeed,
    model,
    oneWayPrint: !isDev() || prefs['one-way-printing'],
    reverseY: prefs['reverse-engraving'],
    segment: prefs['segmented-engraving'],
    shrink: Boolean(doc.auto_shrink && area.autoShrink),
    speedLimit: prefs.vector_speed_constraint ? area.vectorSpeedLimit : undefined,
    travel: travel > 0 ? travel : 7500 / 60,
  };
}

export async function prepareLocalPaths(signal: AbortSignal, model: WorkAreaModel, onProgress?: PreviewProgress) {
  const options = localPathOptions(model);
  const { vectorSimulation } = await import('./localVectors');

  signal.throwIfAborted();

  return vectorSimulation(signal, model, options, onProgress);
}
