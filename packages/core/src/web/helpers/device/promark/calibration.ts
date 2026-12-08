import { sprintf } from 'sprintf-js';

import constant from '@core/app/actions/beambox/constant';
import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { LaserType } from '@core/app/constants/promark-constants';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { swiftrayClient } from '@core/helpers/api/swiftray-client';
import { getDefaultConfig } from '@core/helpers/layer/layer-config-helper';
import { UV_FREQUENCY_LIMIT, UV_POWER_LIMIT } from '@core/helpers/layer/uvPowerFrequency';

import { buildTagScene } from './calibration-tags';
import { getPromarkInfo } from './promark-info';

/**
 * Loads `scene` and converts it. `width` is the field size the scene was drawn for, in mm; without
 * it the document size is used, which clips a calibration pattern drawn for another lens.
 */
/** @returns the estimated task time in seconds, for `doPromarkCalibration` to report progress by */
export const loadTaskToSwiftray = async (scene: string, model: WorkAreaModel, width?: number): Promise<number> => {
  let taskTime = 0;
  const uploadRes = await swiftrayClient.loadSVG(
    {
      data: scene,
      extension: 'svg',
      name: 'calibration.svg',
      thumbnail: '',
      uploadName: 'calibration.svg',
    },
    { onError: () => {}, onFinished: () => {}, onProgressing: () => {} },
    { model, rotaryMode: false },
  );

  if (!uploadRes.success) {
    throw new Error(`Failed to load calibration task: ${uploadRes.error?.message ?? 'Unknown Error'}`);
  }

  const convertRes = await swiftrayClient.convert(
    'gcode',
    {
      onError: () => {},
      onFinished: (_blob, timeCost) => {
        taskTime = timeCost;
      },
      onProgressing: () => {},
    },
    { isPromark: true, model, travelSpeed: 4000, ...(width ? { workarea: { height: width, width } } : {}) },
  );

  if (!convertRes.success) {
    throw new Error(`Failed to convert calibration task: ${convertRes.error?.message ?? 'Unknown Error'}`);
  }

  return taskTime;
};

export const generateCalibrationTaskString = async ({
  module = LayerModule.LASER_UNIVERSAL,
  power = 100,
  speed = 350,
  width,
}: {
  /** Promark is always a galvo, so its layer needs no module; HEXA II names the head. */
  module?: LayerModuleType;
  power?: number;
  speed?: number;
  width: number;
}): Promise<string> => {
  const fileName = 'fcode/promark-calibration.bvg';
  const resp = await fetch(fileName);
  let res = await resp.text();

  res = sprintf(res, { module, power, speed, width: width * constant.dpmm });

  return res;
};

/**
 * Layer parameters of the tag engraving per laser source, at the energy per area the dots of the former task got
 * (MOPA 100 W 20 %, Desktop 50 W 40 %, the rest 100 %, all at 1000 mm/s) with a fill interval of 0.03 mm. A source with power to spare runs that much faster; the ones at 100 % cannot.
 * Measured on MOPA 100 W only (PRD decision 8); the others are scaled from the dot task.
 */
export const getTagLayerParams = () => {
  const defaultConfig = getDefaultConfig();
  const { laserType, watt } = getPromarkInfo();
  const base = {
    fillInterval: 0.06,
    frequency: defaultConfig.frequency ?? 27,
    pulseWidth: defaultConfig.pulseWidth ?? 500,
  };

  // UV output is set by the frequency alone (the power has no effect): use the weakest one
  if (laserType === LaserType.UV) {
    return { ...base, frequency: UV_FREQUENCY_LIMIT.max, power: UV_POWER_LIMIT.min, speed: 1000 };
  }

  if (laserType === LaserType.MOPA && watt === 100) return { ...base, power: 60, speed: 3000 };

  if (laserType === LaserType.Desktop && watt === 50) return { ...base, power: 80, speed: 2000 };

  return { ...base, power: 100, speed: 1000 };
};

/** @returns the estimated task time in seconds */
export const loadCameraCalibrationTagTask = (model: WorkAreaModel, width: number): Promise<number> =>
  loadTaskToSwiftray(buildTagScene(width, getTagLayerParams()), model, width);

export default { loadCameraCalibrationTagTask };
