import { fullColorModules, printingModules, UVModules } from '@core/app/constants/layer-module/layer-modules';
import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';

/**
 * An ordinary laser layer the user can edit and see. Printing and UV layers keep colour data
 * the artwork would lose, and hidden or locked layers are not what the user is working on.
 */
export const isUsableLaserLayer = (layer: Element | null | undefined): boolean => {
  if (!layer) return false;

  if (layer.getAttribute('display') === 'none' || layer.getAttribute('data-lock') === 'true') return false;

  if (layer.getAttribute('data-fullcolor') === '1') return false;

  const module = Number.parseInt(layer.getAttribute('data-module') ?? '', 10) as LayerModuleType;

  return !(printingModules.has(module) || fullColorModules.has(module) || UVModules.has(module));
};
