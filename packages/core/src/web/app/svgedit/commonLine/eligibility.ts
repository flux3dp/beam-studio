import { laserModules, LayerModule, type LayerModuleType } from '@core/app/constants/layer-module/layer-modules';

export function isLaserOutputLayer(layer: Element): boolean {
  const moduleId = Number(layer.getAttribute('data-module') ?? LayerModule.LASER_UNIVERSAL) as LayerModuleType;

  return (
    laserModules.has(moduleId) &&
    Number(layer.getAttribute('data-repeat') ?? 1) > 0 &&
    !layer.matches('[data-ref="1"],[data-ref="true"],[data-fullcolor="1"]')
  );
}

export function isCommonLineLayer(layer: Element): boolean {
  return (
    layer.matches('g.layer[data-common-line="1"]') &&
    Number(layer.getAttribute('data-kerf')) === 0 &&
    isLaserOutputLayer(layer)
  );
}
