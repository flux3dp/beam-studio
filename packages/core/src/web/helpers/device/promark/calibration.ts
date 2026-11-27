import { sprintf } from 'sprintf-js';

import constant from '@core/app/actions/beambox/constant';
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
export const loadTaskToSwiftray = async (scene: string, model: WorkAreaModel, width?: number): Promise<void> => {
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
    { onError: () => {}, onFinished: () => {}, onProgressing: () => {} },
    { isPromark: true, model, travelSpeed: 4000, ...(width ? { workarea: { height: width, width } } : {}) },
  );

  if (!convertRes.success) {
    throw new Error(`Failed to convert calibration task: ${convertRes.error?.message ?? 'Unknown Error'}`);
  }
};

export const generateCalibrationTaskString = async ({
  power = 100,
  speed = 350,
  width,
}: {
  power?: number;
  speed?: number;
  width: number;
}): Promise<string> => {
  const fileName = 'fcode/promark-calibration.bvg';
  const resp = await fetch(fileName);
  let res = await resp.text();

  res = sprintf(res, { power, speed, width: width * constant.dpmm });

  return res;
};

export const loadCameraCalibrationTask = async (model: WorkAreaModel, width: number): Promise<void> => {
  const fileName = `fcode/promark-calibration-${width}.bvg`;
  const resp = await fetch(fileName);
  let scene = await resp.text();
  const defaultConfig = getDefaultConfig();
  const params = {
    frequency: defaultConfig.frequency ?? 27,
    power: 100,
    pulseWidth: defaultConfig.pulseWidth ?? 500,
    speed: 1000,
  };
  const { laserType, watt } = getPromarkInfo();

  if (laserType === LaserType.UV) {
    // UV output is set by the frequency alone (the power has no effect): use the weakest one
    params.frequency = UV_FREQUENCY_LIMIT.max;
    params.power = UV_POWER_LIMIT.min;
  } else if (laserType === LaserType.MOPA) {
    if (watt === 100) {
      params.power = 20;
    }
  } else if (watt === 50) {
    params.power = 40;
  }

  scene = sprintf(scene, params);
  await loadTaskToSwiftray(scene, model, width);
};

/**
 * Layer parameters of the tag engraving per laser source, at the energy per area of the dot task above (fill
 * interval 0.03 mm). A source with power to spare runs that much faster; the ones at 100 % cannot.
 * Measured on MOPA 100 W only (PRD decision 8); the others are scaled from the dot task.
 */
export const getTagLayerParams = () => {
  const defaultConfig = getDefaultConfig();
  const { laserType, watt } = getPromarkInfo();
  const base = {
    fillInterval: 0.03,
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

export const loadCameraCalibrationTagTask = async (model: WorkAreaModel, width: number): Promise<void> => {
  await loadTaskToSwiftray(buildTagScene(width, getTagLayerParams()), model, width);
};

export default { loadCameraCalibrationTask };
