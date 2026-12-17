import { laserModules, LayerModule } from '@core/app/constants/layer-module/layer-modules';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { UV_POWER_LIMIT } from '@core/helpers/layer/uvPowerFrequency';

// Artwork coupons copy a real laser layer. The separate material-grid library
// has its own model-specific persistence and eligibility rules.
export function hasLaserModule(model: WorkAreaModel): boolean {
  return getWorkarea(model).supportedModules?.some((id) => laserModules.has(id)) ?? true;
}

export function sampleLimits(model: WorkAreaModel, moduleId: number, uv: boolean, curved: boolean) {
  const bed = getWorkarea(model);
  const infrared = model === 'fbm2' && moduleId === LayerModule.LASER_1064;
  const max = Math.min(
    bed.maxSpeed,
    infrared ? 150 : Infinity,
    curved ? (bed.curveSpeedLimit?.x ?? Infinity) : Infinity,
  );

  return {
    power: { max: 100, min: uv ? Math.ceil(UV_POWER_LIMIT.min * 1000) / 1000 : 0.001 },
    speed: { max, min: bed.minSpeed },
  };
}
