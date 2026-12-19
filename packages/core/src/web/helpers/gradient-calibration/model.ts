import { galvoModels } from '@core/app/actions/beambox/constant';
import { laserModules } from '@core/app/constants/layer-module/layer-modules';
import { getModuleBoundary } from '@core/app/constants/layer-module/module-boundary';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useCurveEngravingStore } from '@core/app/stores/curveEngravingStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { getDefaultModule } from '@core/helpers/layer-module/layer-module-helper';
import type { GradientResult } from '@core/helpers/swiftray-gradient';

export interface Setting {
  power: number;
  speed: number;
}

export interface Chart {
  columns: number;
  material: string;
  settings: Setting[];
  size: number;
}

export type Source = 'camera' | 'demo' | 'file';
export interface Profile {
  chart: Chart;
  createdAt: string;
  id: string;
  name: string;
  rows: GradientResult['rows'];
  source: Source;
}

export const limits = () => {
  const { rotary_mode: rotary, workarea } = useDocumentStore.getState();
  const fastGradient = useGlobalPreferenceStore.getState().fast_gradient !== false;
  const bed = getWorkarea(workarea);
  const moduleId = getDefaultModule(workarea);
  const { bottom, left, right, top } = getModuleBoundary(workarea, moduleId);

  return {
    fastGradient,
    height: (bed.displayHeight ?? bed.height) - top - bottom,
    left,
    maxSpeed: bed.maxSpeed,
    minSpeed: bed.minSpeed,
    moduleId,
    supported:
      fastGradient &&
      !rotary &&
      !useCurveEngravingStore.getState().hasData &&
      !isInnerEngravingActive() &&
      !galvoModels.has(workarea) &&
      laserModules.has(moduleId),
    top,
    width: bed.width - left - right,
  };
};

export const defaultChart = (): Chart => {
  const { maxSpeed, minSpeed } = limits();
  const fast = Math.min(300, maxSpeed);

  return {
    columns: 32,
    material: '',
    settings: [
      { power: 35, speed: fast },
      { power: 18, speed: Math.max(minSpeed, Math.round(fast / 3)) },
    ],
    size: 4,
  };
};

export const chartSize = ({ columns, settings, size }: Chart) => ({
  height: (6 + 1.75 * settings.length * (256 / columns)) * size,
  width: (6 + columns) * size,
});

export const validName = (name: string) =>
  typeof name === 'string' && name.trim().length > 0 && name.length <= 64 && !/[\p{Cc}\p{Cf}]/u.test(name);

export const validSetting = (s: Setting, { maxSpeed, minSpeed }: { maxSpeed: number; minSpeed: number } = limits()) =>
  s &&
  Number.isFinite(s.power) &&
  s.power >= 1 &&
  s.power <= 100 &&
  Number.isFinite(s.speed) &&
  s.speed >= minSpeed &&
  s.speed <= maxSpeed;

export const chartError = (chart: Chart, device = true) => {
  const { columns, material, settings, size } = chart;

  if (!validName(material)) return 'material';

  if (
    !Number.isFinite(size) ||
    !Number.isInteger(size * 2) ||
    size < 2 ||
    size > 10 ||
    ![16, 32, 64, 256].includes(columns)
  ) {
    return 'size';
  }

  const range = device ? limits() : { maxSpeed: 10000, minSpeed: 0.1 };

  if (
    !Array.isArray(settings) ||
    settings.length < 1 ||
    settings.length > 4 ||
    settings.some((s) => !validSetting(s, range))
  ) {
    return 'settings';
  }

  if (new Set(settings.map((s) => s.power + '/' + s.speed)).size !== settings.length) return 'duplicate';

  if (device) {
    const bed = limits();
    const { height, width } = chartSize(chart);

    if (!bed.fastGradient) return 'fastGradient';

    if (!bed.supported) return 'unsupported';

    if (width > bed.width || height > bed.height) return 'bounds';
  }

  return null;
};
