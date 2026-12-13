import { fullColorModules, type LayerModuleType, UVModules } from '@core/app/constants/layer-module/layer-modules';
import { presetNames } from '@core/app/constants/presetNames';

export function isPrintLayer(layer: Element) {
  const moduleId = Number(layer.getAttribute('data-module')) as LayerModuleType;

  return (
    fullColorModules.has(moduleId) ||
    UVModules.has(moduleId) ||
    presetNames[layer.getAttribute('data-configName') ?? '']?.preset === 'printing'
  );
}

// Legacy layers without a power setting use the editor default. Ink layers can retain unused laser settings.
export function hasPreviewPower(layer: Element) {
  const power = layer.getAttribute('data-strength')?.trim();

  return !power || Number(power) !== 0 || isPrintLayer(layer);
}
