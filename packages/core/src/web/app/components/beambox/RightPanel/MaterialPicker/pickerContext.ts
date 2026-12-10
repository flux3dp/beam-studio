import { promarkModels } from '@core/app/actions/beambox/constant';
import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { laserModules } from '@core/app/constants/layer-module/layer-modules';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getSupportedModules, getWorkarea } from '@core/app/constants/workarea-constants';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { getData } from '@core/helpers/layer/layer-config-helper';
import { getModulesTranslations } from '@core/helpers/layer-module/layer-module-helper';
import { getPresetModel } from '@core/helpers/presets/preset-helper';
import type { ConfigItem } from '@core/interfaces/ILayerConfig';

import { guidedModels } from './catalogue';

/** A layer the choice would be applied to, with what decides its values. */
export interface PickerTarget {
  diode: number;
  dpi: string;
  module: LayerModuleType;
  name: string;
}

/** Why the guided choice cannot be made for the current selection. */
export type PickerBlockReason = 'loading' | 'mixed_modules' | 'no_laser_layer';

export interface PickerContext {
  blockReason: null | PickerBlockReason;
  isDiodeEnabled: boolean;
  /** the module all targets share */
  module?: LayerModuleType;
  presetModel: string;
  /** changes whenever anything the review depends on changes */
  signature: string;
  targets: PickerTarget[];
  workarea: WorkAreaModel;
}

/** Values the parent modal has staged but not written yet: they win over the layer's own. */
export interface StagedValues {
  diode?: number;
  dpi?: string;
  module?: LayerModuleType;
}

/**
 * The guided picker replaces the preset list for a laser layer of a supported 2D document. Promark
 * (marking, UV, inner engraving) and printing keep their own preset list.
 */
export const isGuidedContext = (workarea: WorkAreaModel, module: LayerModuleType | undefined): boolean =>
  guidedModels.has(workarea) && !promarkModels.has(workarea) && module !== undefined && laserModules.has(module);

export const readTargets = (layerNames: string[], staged?: StagedValues): PickerTarget[] =>
  layerNames.flatMap((name) => {
    const layer = layerManager.getLayerElementByName(name);

    if (!layer) return [];

    return [
      {
        diode: staged?.diode ?? (getData(layer, 'diode') as number) ?? 0,
        dpi: staged?.dpi ?? (getData(layer, 'dpi') as string),
        module: staged?.module ?? (getData(layer, 'module') as LayerModuleType),
        name,
      },
    ];
  });

/**
 * Everything the picker shows depends on: the document, its preset model (HEXA RF watt), the diode
 * add-on and, per target layer, module, dpi and diode. Read from the live document each time.
 */
export const getPickerContext = (layerNames: string[], staged?: StagedValues): PickerContext => {
  const { 'enable-diode': enableDiode, workarea } = useDocumentStore.getState();
  const targets = readTargets(layerNames, staged);
  const modules = new Set(targets.map((t) => t.module));
  const presetModel = getPresetModel(workarea);
  let blockReason: null | PickerBlockReason = null;

  if (targets.length === 0 || !targets.some((t) => laserModules.has(t.module))) blockReason = 'no_laser_layer';
  else if (modules.size > 1) blockReason = 'mixed_modules';

  return {
    blockReason,
    isDiodeEnabled: !!enableDiode,
    module: modules.size === 1 ? targets[0].module : undefined,
    presetModel,
    signature: JSON.stringify([
      workarea,
      presetModel,
      !!enableDiode,
      targets.map(({ diode, dpi, module, name }) => [name, module, dpi, diode]),
    ]),
    targets,
    workarea,
  };
};

/** The panel's merged diode value for the targets, as presetAvailability.ts expects it. */
export const getTargetsDiode = (targets: PickerTarget[]): ConfigItem<number> => ({
  hasMultiValue: new Set(targets.map((t) => t.diode)).size > 1,
  value: targets.some((t) => t.diode === 1) ? 1 : 0,
});

/** "beamo", "HEXA RF 60W", "Ador · 10W Diode Laser": the machine the values are for. */
export const getMachineLabel = (workarea: WorkAreaModel, module: LayerModuleType | undefined): string => {
  const { label } = getWorkarea(workarea);
  const parts: string[] = [workarea === 'fhx2rf' ? `${label} ${useCanvasStore.getState().watt}W` : label];

  if (module !== undefined && getSupportedModules(workarea).length > 1) {
    const moduleName = getModulesTranslations()[module];

    if (moduleName) parts.push(moduleName);
  }

  return parts.join(' · ');
};
