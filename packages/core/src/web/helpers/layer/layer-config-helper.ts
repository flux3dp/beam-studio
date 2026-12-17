import { pipe } from 'remeda';
import { match } from 'ts-pattern';

import { promarkModels } from '@core/app/actions/beambox/constant';
import { DEFAULT_CAP_INTERVAL, DEFAULT_LAYER_SPACING, DEFAULT_POINT_SPACING } from '@core/app/constants/innerEngraving';
import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import {
  fullColorModules,
  LayerModule,
  printingModules,
  UVModules,
} from '@core/app/constants/layer-module/layer-modules';
import { getPromarkSourceDefaults, LaserType } from '@core/app/constants/promark-constants';
import { getEngraveDpmm, getPrintingDpmm } from '@core/app/constants/resolutions';
import { getSupportedModules, getWorkarea } from '@core/app/constants/workarea-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import history from '@core/app/svgedit/history/history';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import updateLayerColorFilter from '@core/helpers/color/updateLayerColorFilter';
import { getBeamGoWatt } from '@core/helpers/device/beamgo/settings';
import { getPromarkInfo } from '@core/helpers/device/promark/promark-info';
import toggleFullColorLayer from '@core/helpers/layer/full-color/toggleFullColorLayer';
import {
  UV_FREQUENCY_LIMIT,
  UV_POWER_LIMIT,
  uvFrequencyToPower,
  uvPowerToFrequency,
} from '@core/helpers/layer/uvPowerFrequency';
import { getDefaultModule, getPrintingModule } from '@core/helpers/layer-module/layer-module-helper';
import { getAllPresets, getDefaultPreset } from '@core/helpers/presets/preset-helper';
import { regulateEngraveDpiOption } from '@core/helpers/regulateEngraveDpi';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type { ConfigKey, ConfigKeyTypeMap, ILayerConfig, Preset } from '@core/interfaces/ILayerConfig';

export const attributeMap: Record<ConfigKey, string> = {
  accX: 'data-accX',
  accY: 'data-accY',
  airAssist: 'data-airAssist',
  amAngleMap: 'data-amAngleMap',
  amDensity: 'data-amDensity',
  backlash: 'data-backlash',
  backlashOverride: 'data-backlashOverride',
  biDirectional: 'data-biDirectional',
  blendKWithCmy: 'data-blendKWithCmy',
  ceZHighSpeed: 'data-ceZHighSpeed',
  clipRect: 'data-clipRect',
  color: 'data-color',
  colorCurvesMap: 'data-colorCurvesMap',
  commonLine: 'data-common-line',
  configName: 'data-configName',
  cRatio: 'data-cRatio',
  crossHatch: 'data-crossHatch',
  diode: 'data-diode',
  dottingTime: 'data-dottingTime',
  dpi: 'data-dpi',
  fillAngle: 'data-fillAngle',
  fillDwellAdaptive: 'data-fillDwellAdaptive',
  fillDwellTime: 'data-fillDwellTime',
  fillInterleave: 'data-fillInterleave',
  fillInterval: 'data-fillInterval',
  focus: 'data-focus',
  focusReverse: 'data-focusRev',
  focusStep: 'data-focusStep',
  focusStepReverse: 'data-focusStepRev',
  frequency: 'data-frequency',
  fullcolor: 'data-fullcolor',
  halftone: 'data-halftone',
  height: 'data-height',
  highQuality: 'data-highQuality',
  ink: 'data-ink',
  interpolation: 'data-interpolation',
  kerf: 'data-kerf',
  kRatio: 'data-kRatio',
  laserFrequency: 'data-laserFrequency',
  materialId: 'data-materialId',
  minPadding: 'data-minPadding',
  minPaddingOverride: 'data-minPaddingOverride',
  minPower: 'data-minPower',
  module: 'data-module',
  mRatio: 'data-mRatio',
  multipass: 'data-multipass',
  nozzleMode: 'data-nozzleMode',
  nozzleOffsetX: 'data-nozzleOffsetX',
  nozzleOffsetY: 'data-nozzleOffsetY',
  oneWayEngraving: 'data-owe',
  oneWayEngravingReverse: 'data-oweRev',
  power: 'data-strength',
  presetId: 'data-presetId',
  printingBotPadding: 'data-printingBotPadding',
  printingSpeed: 'data-printingSpeed',
  printingStrength: 'data-printingStrength',
  printingTopPadding: 'data-printingTopPadding',
  pulseWidth: 'data-pulseWidth',
  qPulseWidth: 'data-qPulseWidth',
  ref: 'data-ref',
  refreshInterval: 'data-refreshInterval',
  refreshThreshold: 'data-refreshThreshold',
  repeat: 'data-repeat',
  rightPadding: 'data-rightPadding',
  scA0: 'data-scA0',
  scAMax: 'data-scAMax',
  scEnable: 'data-scEnable',
  scJerk: 'data-scJerk',
  scoreOnly: 'data-template-score',
  speed: 'data-speed',
  split: 'data-split',
  // inner engraving: the same names Swiftray reads off the layer
  stlCapInterval: 'data-stl-cap-interval',
  stlFillCaps: 'data-stl-fill-caps',
  stlLayerSpacing: 'data-stl-layer-spacing',
  stlMinLayerSpacing: 'data-stl-min-layer-spacing',
  stlMode: 'data-stl-mode',
  stlPointSpacing: 'data-stl-point-spacing',
  stlSolid: 'data-stl-solid',
  texture: 'data-texture',
  textureMode: 'data-textureMode',
  textureRandomIntensity: 'data-textureRandomIntensity',
  textureStripeAngle: 'data-textureStripeAngle',
  textureStripeIntensity: 'data-textureStripeIntensity',
  textureStripeInterval: 'data-textureStripeInterval',
  travelSpeed: 'data-travelSpeed',
  uvCuringAfter: 'data-uvCuringAfter',
  uvCuringRepeat: 'data-uvCuringRepeat',
  uvPrintingRepeat: 'data-uvPrintingRepeat',
  uvStrength: 'data-uvStrength',
  uvXStep: 'data-uvXStep',
  wInk: 'data-wInk',
  wMultipass: 'data-wMultipass',
  wobbleDiameter: 'data-wobbleDiameter',
  wobbleStep: 'data-wobbleStep',
  wRepeat: 'data-wRepeat',
  wSpeed: 'data-wSpeed',
  yRatio: 'data-yRatio',
  zStep: 'data-zstep',
};

export const CUSTOM_PRESET_CONSTANT = ' ';

export const baseConfig: Partial<ConfigKeyTypeMap> = {
  accX: 0,
  accY: 0,
  airAssist: 100,
  amDensity: 2,
  backlash: 0,
  backlashOverride: false,
  biDirectional: true,
  blendKWithCmy: false,
  ceZHighSpeed: false,
  commonLine: false,
  configName: '',
  cRatio: 100,
  diode: 0,
  dottingTime: 100,
  dpi: regulateEngraveDpiOption(
    useGlobalPreferenceStore.getState().model,
    useGlobalPreferenceStore.getState().engrave_dpi,
  ),
  fillAngle: 0,
  fillDwellAdaptive: false,
  // negative keeps the last used value while the pause is off, like focus / wobble
  fillDwellTime: -50000,
  fillInterleave: false,
  fillInterval: 0.01,
  focus: -2,
  focusReverse: false,
  focusStep: -2,
  focusStepReverse: false,
  frequency: 27,
  halftone: 1, // 1 for fm, 2 for am
  height: -3,
  highQuality: false,
  ink: useGlobalPreferenceStore.getState()['multipass-compensation'] ? 3 : 1,
  interpolation: 1,
  kerf: 0,
  kRatio: 100,
  laserFrequency: 0,
  minPadding: 0,
  minPaddingOverride: false,
  minPower: 0,
  module: LayerModule.LASER_UNIVERSAL,
  mRatio: 100,
  multipass: 3,
  /** 1 for left, 2 for right, 3 for both */
  nozzleMode: 3,
  nozzleOffsetX: 0,
  nozzleOffsetY: 0,
  oneWayEngraving: false,
  oneWayEngravingReverse: false,
  power: 15,
  printingSpeed: 60,
  printingStrength: 100,
  pulseWidth: 500,
  qPulseWidth: 1,
  refreshInterval: 30,
  refreshThreshold: 0,
  repeat: 1,
  rightPadding: 0,
  scA0: 0,
  scAMax: 0,
  scEnable: true,
  scJerk: 0,
  scoreOnly: false,
  speed: 20,
  texture: false,
  textureMode: 1, // 1 for random, 2 for stripe
  textureRandomIntensity: 30,
  textureStripeAngle: 45,
  textureStripeIntensity: 50,
  textureStripeInterval: 0.5,
  travelSpeed: 0,
  uvCuringAfter: false,
  uvCuringRepeat: 1,
  uvPrintingRepeat: 1,
  uvStrength: 30,
  uvXStep: 1,
  wInk: useGlobalPreferenceStore.getState()['multipass-compensation'] ? -12 : -4,
  wMultipass: 3,
  wobbleDiameter: -0.2,
  wobbleStep: -0.05,
  wRepeat: 1,
  wSpeed: 100,
  yRatio: 100,
  zStep: 0,
};

useGlobalPreferenceStore.subscribe(
  (state) => state['multipass-compensation'],
  (value) => {
    baseConfig.ink = value ? 3 : 1;
    baseConfig.wInk = value ? -12 : -4;
  },
);

const updateDefaultDpi = (): void => {
  baseConfig.dpi = regulateEngraveDpiOption(
    useDocumentStore.getState().workarea,
    useGlobalPreferenceStore.getState().engrave_dpi,
  );
};

useGlobalPreferenceStore.subscribe((state) => state.engrave_dpi, updateDefaultDpi);
useDocumentStore.subscribe((state) => state.workarea, updateDefaultDpi);

export const moduleBaseConfig: Partial<Record<LayerModuleType, Partial<Omit<ConfigKeyTypeMap, 'module'>>>> = {
  [LayerModule.PRINTER]: {
    amDensity: 2,
    halftone: 1,
  },
  [LayerModule.PRINTER_4C]: {
    amDensity: 5,
    halftone: 2,
    ink: 70,
    printingSpeed: 25,
  },
  [LayerModule.UV_VARNISH]: {
    ink: 100,
    multipass: 1,
  },
  [LayerModule.UV_WHITE_INK]: {
    ink: 100,
    multipass: 1,
  },
};

export const booleanConfig: ConfigKey[] = [
  'blendKWithCmy',
  'fullcolor',
  'ref',
  'split',
  'biDirectional',
  'crossHatch',
  'fillDwellAdaptive',
  'fillInterleave',
  'ceZHighSpeed',
  'scEnable',
  'commonLine',
  'scoreOnly',
  'uvCuringAfter',
  'highQuality',
  'backlashOverride',
  'minPaddingOverride',
  'oneWayEngraving',
  'oneWayEngravingReverse',
  'texture',
  'focusReverse',
  'focusStepReverse',
  'stlFillCaps',
  'stlSolid',
] as const;
export const optionalNumberConfigs: ConfigKey[] = ['printingTopPadding', 'printingBotPadding'] as const;
export const objectConfig: ConfigKey[] = ['amAngleMap', 'colorCurvesMap'] as const;
export const timeRelatedConfigs: Set<ConfigKey> = new Set([
  'speed',
  'repeat',
  'highQuality',
  'commonLine',
  'kerf',
  'oneWayEngraving',
  'oneWayEngravingReverse',
  'minPadding',
  'minPaddingOverride',
  'accX',
  'accY',
  'travelSpeed',
  // printing
  'printingSpeed',
  'multipass',
  'refreshInterval',
  'refreshThreshold',
  // promark
  'dottingTime',
  'fillInterval',
  'fillAngle',
  'biDirectional',
  'crossHatch',
  'fillInterleave',
  'fillDwellTime',
  'fillDwellAdaptive',
  'wobbleDiameter',
  'wobbleStep',
  // inner engraving
  'stlMode',
  'stlPointSpacing',
  'stlLayerSpacing',
  'stlMinLayerSpacing',
  'stlSolid',
  'stlFillCaps',
  'stlCapInterval',
  // UV
  'interpolation',
  'rightPadding',
  'uvXStep',
]);
export const presetRelatedConfigs: Set<ConfigKey> = new Set([
  'power',
  'speed',
  'repeat',
  'ink',
  'printingSpeed',
  'multipass',
  'zStep',
  'dottingTime',
  'frequency',
  'pulseWidth',
  'stlMode',
  'stlPointSpacing',
  'stlLayerSpacing',
  'stlMinLayerSpacing',
  'stlSolid',
]);

export const laserConfigKeys: ConfigKey[] = [
  'speed',
  'power',
  'minPower',
  'repeat',
  'height',
  'zStep',
  'focus',
  'focusStep',
] as const;

export const printerConfigKeys: ConfigKey[] = [
  'speed', // this will be used as printingSpeed
  'ink',
  'multipass',
  'cRatio',
  'mRatio',
  'yRatio',
  'kRatio',
  'printingStrength',
  'halftone',
  'wInk',
  'wSpeed',
  'wMultipass',
  'wRepeat',
  'repeat',
] as const;

export const promarkConfigKeys: ConfigKey[] = [
  'speed',
  'power',
  'repeat',
  'pulseWidth',
  'qPulseWidth',
  'frequency',
  'fillInterval',
  'fillAngle',
  'biDirectional',
  'crossHatch',
  'fillInterleave',
  'fillDwellTime',
  'fillDwellAdaptive',
  'focus',
  'focusStep',
  'dottingTime',
  'wobbleStep',
  'wobbleDiameter',
] as const;

/** Written on Promark layers only while inner engraving is on, so 2D layers never carry them. */
export const innerEngravingConfigKeys: ConfigKey[] = [
  'stlMode',
  'stlPointSpacing',
  'stlLayerSpacing',
  'stlMinLayerSpacing',
  'stlSolid',
  'stlFillCaps',
  'stlCapInterval',
] as const;

/**
 * Layer defaults while inner engraving is on: the K9 crystal contour-dotting preset. The frequency
 * stands for the UV power (see uvPowerFrequency.ts), so the power is derived from it.
 */
const innerEngravingDefaults: Partial<ConfigKeyTypeMap> = {
  dottingTime: 150,
  frequency: 110,
  speed: 180,
  stlCapInterval: DEFAULT_CAP_INTERVAL,
  stlFillCaps: false,
  stlLayerSpacing: DEFAULT_LAYER_SPACING,
  stlMinLayerSpacing: 0,
  stlMode: 'dot',
  stlPointSpacing: DEFAULT_POINT_SPACING,
  stlSolid: false,
};

// Forced Keys: If not set, use default value
export const forcedKeys = ['speed', 'power', 'ink', 'multipass', 'halftone', 'repeat'] as const;

const getLayerElementByName = (layerName: string) =>
  pipe(
    //
    Array.from(document.querySelectorAll('g.layer')),
    (layers) => layers.find((l) => l?.querySelector<SVGTitleElement>(':scope > title')?.textContent === layerName),
  );

/**
 * Resolve the output resolution (px/mm) a layer will actually be exported at.
 * Printing and UV layers use the printer's fixed dpmm; laser layers use the layer's dpi option.
 */
export const getLayerDpmm = (layer: Element | null | undefined): number => {
  const layerModule = getData(layer, 'module')!;
  const exportDpmm =
    printingModules.has(layerModule) || UVModules.has(layerModule)
      ? getPrintingDpmm(layerModule)
      : getEngraveDpmm(getData(layer, 'dpi') ?? 'medium', useDocumentStore.getState().workarea);

  return exportDpmm;
};

/**
 * Promark UV sets its output through the frequency, so power and frequency are written together
 * (see uvPowerFrequency.ts).
 */
export const isPromarkUV = (): boolean =>
  promarkModels.has(useDocumentStore.getState().workarea) && getPromarkInfo().laserType === LaserType.UV;

/**
 * @returns Default config based on Promark laser type and watt
 */
export const getDefaultConfig = (): Partial<ConfigKeyTypeMap> => {
  const workarea = useDocumentStore.getState().workarea;
  const isPromark = promarkModels.has(workarea);
  const config = structuredClone(baseConfig);

  if (workarea === 'fbg1') {
    Object.assign(config, {
      dottingTime: getBeamGoWatt() === 20 ? 200 : 350,
      dpi: 'medium',
      fillInterval: 0.1,
      frequency: 10,
      power: 80,
      pulseWidth: 0,
      qPulseWidth: 0,
      repeat: 1,
      speed: getBeamGoWatt() === 20 ? 600 : 300,
      travelSpeed: 2000,
      wobbleDiameter: 0,
      wobbleStep: 0,
    });
  }

  if (isPromark) {
    const promarkInfo = getPromarkInfo();

    config.speed = 1000;
    Object.assign(config, getPromarkSourceDefaults(promarkInfo));

    if (isInnerEngravingActive()) Object.assign(config, innerEngravingDefaults);

    // UV power stands for its frequency, so the two have to agree
    if (promarkInfo.laserType === LaserType.UV) config.power = uvFrequencyToPower(config.frequency!);
  }

  return config;
};

/**
 * getData from layer element
 * @param layer layer Element
 * @param key data key
 * @param applyPrinting if true, return printingSpeed if module is printer and type is speed
 * @returns data value in type T
 */
export const getData = <T extends ConfigKey>(
  layer: Element | null | undefined,
  key: T,
  applyPrinting = false,
): ConfigKeyTypeMap[T] | undefined => {
  let attr = attributeMap[key];

  if (!attr || !layer) {
    return undefined;
  }

  const defaultConfig = getDefaultConfig();

  if (
    key === 'speed' &&
    applyPrinting &&
    printingModules.has(Number.parseInt(layer.getAttribute(attributeMap.module) ?? '', 10))
  ) {
    key = 'printingSpeed' as T;
    attr = attributeMap.printingSpeed;
  }

  if (['clipRect', 'color', 'configName', 'dpi', 'materialId', 'presetId', 'stlMode'].includes(key)) {
    return (layer.getAttribute(attr) || defaultConfig[key]) as ConfigKeyTypeMap[T];
  }

  if (booleanConfig.includes(key)) {
    return (layer.getAttribute(attr) === '1') as ConfigKeyTypeMap[T];
  }

  if (objectConfig.includes(key)) {
    const value = layer.getAttribute(attr);

    if (value) {
      try {
        return JSON.parse(value) as ConfigKeyTypeMap[T];
      } catch (e) {
        console.error(`Failed to parse object config for key "${key}":`, e);
      }
    }

    return defaultConfig[key] as ConfigKeyTypeMap[T];
  }

  if (key === 'module') {
    return Number(layer.getAttribute(attr) || LayerModule.LASER_UNIVERSAL) as ConfigKeyTypeMap[T];
  }

  if (optionalNumberConfigs.includes(key)) {
    const value = layer.getAttribute(attr);

    if (value === null || value === undefined) return undefined;
  }

  return Number(layer.getAttribute(attr) || defaultConfig[key]) as ConfigKeyTypeMap[T];
};

export const writeDataLayer = <T extends ConfigKey>(
  layer: Element,
  key: T,
  value: ConfigKeyTypeMap[T] | undefined,
  {
    applyPrinting,
    batchCmd,
    shouldApplyModuleBaseConfig = true,
  }: { applyPrinting?: boolean; batchCmd?: IBatchCommand; shouldApplyModuleBaseConfig?: boolean } = {},
): void => {
  if (!layer) {
    return;
  }

  let attr = attributeMap[key];

  if (!attr) {
    return;
  }

  if (
    key === 'speed' &&
    applyPrinting &&
    printingModules.has(Number.parseInt(layer.getAttribute(attributeMap.module) ?? '', 10))
  ) {
    attr = attributeMap.printingSpeed;
  }

  // Inner engraving is fixed at one pass: a second one has to travel through the cracks the first
  // left behind, which scatter it. The panel hides the control, and this is what keeps a
  // preset — the one other way a layer gets its repeat — from putting a different number in.
  if (key === 'repeat' && isInnerEngravingActive()) {
    value = 1 as ConfigKeyTypeMap[T];
  }

  const originalValue = layer.getAttribute(attr);

  if (booleanConfig.includes(key)) {
    const falseValue = baseConfig[key] === false ? undefined : '0';

    value = (value ? '1' : falseValue) as ConfigKeyTypeMap[T];
  }

  if (objectConfig.includes(key)) {
    value = (value ? JSON.stringify(value) : undefined) as ConfigKeyTypeMap[T];
  }

  if (value === undefined) {
    layer.removeAttribute(attr);
  } else {
    layer.setAttribute(attr, String(value));
  }

  if (batchCmd) {
    const cmd = new history.ChangeElementCommand(layer, { [attr]: originalValue });

    batchCmd.addSubCommand(cmd);
  }

  if (key === 'module' && shouldApplyModuleBaseConfig) {
    applyModuleBaseConfig(layer, value as LayerModuleType, { parentCmd: batchCmd });
  }
};

export const writeData = <T extends ConfigKey>(
  layerName: string,
  key: ConfigKey,
  value: ConfigKeyTypeMap[T] | undefined,
  opts?: { applyPrinting?: boolean; batchCmd?: IBatchCommand; shouldApplyModuleBaseConfig?: boolean },
): void => {
  const layer = getLayerElementByName(layerName);

  if (!layer) {
    return;
  }

  writeDataLayer(layer, key, value, opts);
};

export const getMultiSelectData = <T extends ConfigKey>(
  layers: Element[],
  currentLayerIdx: number,
  key: T,
): { hasMultiValue: boolean; value: ConfigKeyTypeMap[T] | undefined } => {
  const mainIndex = currentLayerIdx > -1 ? currentLayerIdx : 0;
  const mainLayer = layers[mainIndex] || layers.find(Boolean);

  if (!mainLayer) {
    return { hasMultiValue: false, value: undefined };
  }

  let value = getData(mainLayer, key, true);
  let hasMultiValue = false;

  for (let i = 0; i < layers.length; i++) {
    if (i === currentLayerIdx) continue;

    const layer = layers[i];

    if (layer) {
      const layerValue = getData(layer, key, true);

      if (value === layerValue) continue;

      hasMultiValue = true;

      if (key === 'height') {
        // Always use the max value
        value = Math.max(value as number, layerValue as number) as ConfigKeyTypeMap[T];

        if ((value as number) > 0) {
          break;
        }
      } else if (key === 'diode') {
        // Always use on if there is any on
        value = 1 as ConfigKeyTypeMap[T];
        break;
      } else if (booleanConfig.includes(key)) {
        // Always use true if there is any true
        value = true as ConfigKeyTypeMap[T];
        break;
      } else if (key === 'module') {
        // Always use the UV module if there is any
        if ([layerValue, value].includes(LayerModule.UV_PRINT as any)) {
          value = LayerModule.UV_PRINT as ConfigKeyTypeMap[T];
        }

        break;
      } else {
        break;
      }
    }
  }

  return { hasMultiValue, value };
};

export const initLayerConfig = (layer: Element): void => {
  if (!layer) {
    console.warn('initLayerConfig: Layer not found');

    return;
  }

  const workarea = useDocumentStore.getState().workarea;
  const supportModules = getSupportedModules(workarea);
  const defaultConfig = getDefaultConfig();
  const keys = Object.keys(defaultConfig) as ConfigKey[];
  const defaultModule = getDefaultModule();

  for (const key of keys) {
    if (defaultConfig[key] !== undefined) {
      if (key === 'module') {
        const targetModule = supportModules.includes(defaultConfig.module!) ? defaultConfig.module! : defaultModule;

        writeDataLayer(layer, key, targetModule, { shouldApplyModuleBaseConfig: false });

        if (printingModules.has(targetModule)) {
          writeDataLayer(layer, 'fullcolor', true);
        }
      } else {
        writeDataLayer(layer, key, defaultConfig[key] as number | string);
      }
    }
  }
};

/** Every key with an attribute, except the inner engraving ones outside inner engraving. */
const getReadableConfigKeys = (): ConfigKey[] => {
  const keys = Object.keys(attributeMap) as ConfigKey[];

  return isInnerEngravingActive() ? keys : keys.filter((key) => !innerEngravingConfigKeys.includes(key));
};

/** @param base the base layer's name, or its group element — which may be a detached (e.g. just-deleted) node */
export const cloneLayerConfig = (targetLayerName: string, base: Element | string): void => {
  const targetLayer = getLayerElementByName(targetLayerName);

  if (!targetLayer) return;

  const baseLayer = typeof base === 'string' ? getLayerElementByName(base) : base;

  if (!baseLayer) {
    initLayerConfig(targetLayer);
  } else {
    const keys = getReadableConfigKeys();

    for (const key of keys) {
      if (booleanConfig.includes(key)) {
        if (getData(baseLayer, key)) writeDataLayer(targetLayer, key, true, { shouldApplyModuleBaseConfig: false });
      } else {
        const value = getData(baseLayer, key);

        if (value || value === 0) writeDataLayer(targetLayer, key, value, { shouldApplyModuleBaseConfig: false });
      }
    }
    updateLayerColorFilter(targetLayer as SVGGElement);
  }
};

export const getLayerConfig = (layerName: string): ILayerConfig | null => {
  const layer = getLayerElementByName(layerName);

  if (!layer) return null;

  const data: Partial<ILayerConfig> = {};
  const keys = getReadableConfigKeys();

  for (const key of keys) {
    // @ts-expect-error type mismatch
    data[key] = { value: getData(layer, key, true) };
  }

  return data as ILayerConfig;
};

export const getLayersConfig = (layerNames: string[], currentLayerName?: string): ILayerConfig => {
  const layers = layerNames.map((layerName) => getLayerElementByName(layerName)).filter(Boolean);
  const currentLayerIdx = currentLayerName ? layerNames.indexOf(currentLayerName) : -1;
  const data = {};
  const keys = getReadableConfigKeys();

  for (const key of keys) {
    // @ts-expect-error type mismatch
    data[key] = getMultiSelectData(layers, currentLayerIdx, key);
  }

  return data as ILayerConfig;
};

export const toggleModuleAfterWorkareaChange = (): void => {
  const workarea = useDocumentStore.getState().workarea;
  const supportedModules = getSupportedModules(workarea);
  const defaultModule = getDefaultModule();
  const printingModule = getPrintingModule();

  // every canvas of the document runs on the new work area
  layerManager.getDocumentLayers().forEach((layer) => {
    const layerElement = layer.getGroup();

    if (!layerElement) return;

    const originalModule = getData(layerElement, 'module') as LayerModuleType;

    if (!supportedModules.includes(originalModule)) {
      const targetModule = (printingModules.has(originalModule) ? printingModule : defaultModule) ?? defaultModule;

      writeDataLayer(layerElement, 'module', targetModule);

      if (fullColorModules.has(targetModule) !== fullColorModules.has(originalModule)) {
        toggleFullColorLayer(layerElement, { addToHistory: false, val: fullColorModules.has(targetModule) });
      }
    }
  });
};

export const applyModuleBaseConfig = (
  layer: Element,
  module: LayerModuleType,
  { parentCmd }: { parentCmd?: IBatchCommand } = {},
): void => {
  const configs = moduleBaseConfig[module];

  if (!configs) {
    return;
  }

  for (const key of Object.keys(configs) as ConfigKey[]) {
    const value = configs[key as keyof typeof configs];

    writeDataLayer(layer, key, value, { batchCmd: parentCmd });
  }
};

export const getConfigKeys = (module: LayerModuleType): ConfigKey[] => {
  const workarea = useDocumentStore.getState().workarea;

  if (workarea === 'fbg1') {
    return [
      'speed',
      'power',
      'repeat',
      'frequency',
      'fillInterval',
      'fillAngle',
      'biDirectional',
      'crossHatch',
      'dottingTime',
      'dpi',
      'travelSpeed',
    ];
  }

  if (promarkModels.has(workarea)) {
    return isInnerEngravingActive() ? [...promarkConfigKeys, ...innerEngravingConfigKeys] : promarkConfigKeys;
  }

  if (printingModules.has(module)) {
    return printerConfigKeys;
  }

  return laserConfigKeys;
};

export const getPromarkLimit = (): {
  frequency?: { max: number; min: number };
  /** Only UV narrows the power range; elsewhere it is 0–100. */
  power?: { max: number; min: number };
  pulseWidth?: { max: number; min: number };
  qPulseWidth?: { max: number; min: number };
} =>
  // pulseWidth for M100 V1: 10~500, M20 V1: 2~350
  match(getPromarkInfo())
    .with({ laserType: LaserType.UV }, () => ({
      frequency: { ...UV_FREQUENCY_LIMIT },
      power: { ...UV_POWER_LIMIT },
      qPulseWidth: { max: 1365, min: 0.021 },
    }))
    .with({ laserType: LaserType.MOPA, watt: 60 }, () => ({
      frequency: { max: 3000, min: 1 },
      pulseWidth: { max: 500, min: 2 },
    }))
    .with({ laserType: LaserType.MOPA }, () => ({
      frequency: { max: 4000, min: 1 },
      pulseWidth: { max: 500, min: 2 },
    }))
    .with({ watt: 50 }, () => ({ frequency: { max: 170, min: 45 } }))
    .with({ watt: 30 }, () => ({ frequency: { max: 60, min: 30 } }))
    .otherwise(() => ({ frequency: { max: 60, min: 27 } }));

/**
 * Write a UV layer's power and frequency so the two agree.
 *
 * UV realises power through the frequency (uvPowerFrequency.ts), so a layer always carries both.
 * The power is the source of truth: clamped to the UV range, the frequency is derived from it and
 * the power rewritten to what that frequency stands for. At 100% the frequency given (or the
 * layer's own) is kept when it is already in the 30–40kHz band, see uvPowerToFrequency. Without a
 * power (the default UV presets carry a frequency only) the power follows the frequency.
 */
export const writeUvPowerFrequency = (
  layer: Element,
  { frequency, power }: { frequency?: number; power?: number },
  opts: { batchCmd?: IBatchCommand } = {},
): void => {
  if (power !== undefined) {
    const clampedPower = Math.max(UV_POWER_LIMIT.min, Math.min(power, UV_POWER_LIMIT.max));
    // at 100% the frequency given (the preset's, or the layer's own) stays when it is already in
    // the 30–40kHz band, see uvPowerToFrequency
    const uvFrequency = uvPowerToFrequency(clampedPower, frequency ?? (getData(layer, 'frequency') as number));

    writeDataLayer(layer, 'frequency', uvFrequency, opts);
    writeDataLayer(layer, 'power', uvFrequencyToPower(uvFrequency), opts);
  } else if (frequency !== undefined) {
    writeDataLayer(layer, 'power', uvFrequencyToPower(frequency), opts);
  }
};

/**
 * The values a preset writes to a layer, before any write: the overrides for the layer's dpi on
 * top of the base values, a default for each forced key the preset leaves out, and the speed
 * clamped to the document's workarea. Keys the preset omits and that are not forced are absent, so
 * the layer keeps them. One calculation for applyPreset, the panel's staged payload and the
 * material picker's review, so what is shown is what is written.
 */
export const resolvePresetConfig = (
  preset: Preset,
  { dpi, module }: { dpi: string | undefined; module: LayerModuleType },
): Partial<ConfigKeyTypeMap> => {
  const { maxSpeed, minSpeed } = getWorkarea(useDocumentStore.getState().workarea);
  // the dpiOverrides map itself never leaks into a data-* attribute
  const { dpiOverrides, ...base } = preset;
  const resolved: Preset = { ...base, ...(dpi ? dpiOverrides?.[dpi as keyof typeof dpiOverrides] : undefined) };
  const defaultConfig = getDefaultConfig();
  const result: Partial<ConfigKeyTypeMap> = {};

  for (const key of getConfigKeys(module)) {
    let value = resolved[key];

    if (value === undefined) {
      if (!forcedKeys.includes(key as (typeof forcedKeys)[number])) continue;

      value = defaultConfig[key];
    }

    if (key === 'printingSpeed') continue;

    if (key === 'speed') {
      value = Math.max(minSpeed, Math.min(value as number, maxSpeed));
    }

    (result as Record<ConfigKey, unknown>)[key] = value;
  }

  return result;
};

export const applyPreset = (
  layer: Element,
  preset: Preset,
  opts: { applyName?: boolean; batchCmd?: IBatchCommand } = {},
): void => {
  console.warn('Applying preset:', preset);

  const { applyName = true, batchCmd } = opts;
  // Resolve dpi-specific overrides against the target layer's current dpi
  const dpi = getData(layer, 'dpi')!;
  const { dpiOverrides, ...base } = preset;
  const resolved: Preset = { ...base, ...dpiOverrides?.[dpi] };
  const { module = LayerModule.LASER_UNIVERSAL } = resolved;
  const values = resolvePresetConfig(preset, { dpi, module: module as LayerModuleType });

  for (const [key, value] of Object.entries(values) as Array<[ConfigKey, ConfigKeyTypeMap[ConfigKey]]>) {
    writeDataLayer(layer, key, value, { applyPrinting: printingModules.has(module), batchCmd });
  }

  // a UV preset may carry power, frequency or both: the power is what the user set, so it wins
  // (see writeUvPowerFrequency); the default UV presets carry a frequency only
  if (isPromarkUV()) {
    writeUvPowerFrequency(layer, resolved.power === undefined ? { frequency: resolved.frequency } : resolved, {
      batchCmd,
    });
  }

  if (applyName) {
    writeDataLayer(layer, 'configName', (preset.isDefault ? preset.key : preset.name) || CUSTOM_PRESET_CONSTANT, {
      batchCmd,
    });

    // Stale Material Browser refs would win over the new name (the browser writes its own afterwards)
    for (const key of ['materialId', 'presetId'] as const) {
      if (getData(layer, key)) writeDataLayer(layer, key, undefined, { batchCmd });
    }
  }
};

/**
 * Material Browser (new mode) replaces the legacy re-resolution below with its own,
 * injected here to avoid a circular import. The legacy body clears configName for
 * unknown names and reverts customized values, which would destroy new-mode refs.
 */
let postPresetChangeOverride: (() => void) | null = null;

export const setPostPresetChangeOverride = (override: (() => void) | null): void => {
  postPresetChangeOverride = override;
};

/**
 * Clamp a layer's speed / printing speed / promark frequency & pulse width to the
 * active workarea limits. Shared by the legacy postPresetChange and the Material
 * Browser's replacement.
 */
export const clampLayerConfigLimits = (layerElement: Element): void => {
  const workarea = useDocumentStore.getState().workarea;
  const { maxSpeed, minSpeed } = getWorkarea(workarea);
  const isPromark = promarkModels.has(workarea);
  const promarkLimit = isPromark ? getPromarkLimit() : null;
  const speed = getData(layerElement, 'speed') as number;

  if (speed > maxSpeed) {
    writeDataLayer(layerElement, 'speed', maxSpeed);
  }

  if (speed < minSpeed) {
    writeDataLayer(layerElement, 'speed', minSpeed);
  }

  const printingSpeed = getData(layerElement, 'printingSpeed') as number;

  if (printingSpeed > maxSpeed) {
    writeDataLayer(layerElement, 'printingSpeed', maxSpeed);
  }

  if (printingSpeed < minSpeed) {
    writeDataLayer(layerElement, 'printingSpeed', minSpeed);
  }

  if (isPromark) {
    if (isPromarkUV()) {
      // the power is the source on UV: clamped to its range, and the frequency follows it
      writeUvPowerFrequency(layerElement, {
        frequency: getData(layerElement, 'frequency') as number,
        power: getData(layerElement, 'power') as number,
      });
    } else if (promarkLimit?.frequency) {
      const frequency = getData(layerElement, 'frequency') as number;

      if (frequency < promarkLimit.frequency.min) {
        writeDataLayer(layerElement, 'frequency', promarkLimit.frequency.min);
      } else if (frequency > promarkLimit.frequency.max) {
        writeDataLayer(layerElement, 'frequency', promarkLimit.frequency.max);
      }
    }

    if (promarkLimit?.pulseWidth) {
      const pulseWidth = getData(layerElement, 'pulseWidth') as number;

      if (pulseWidth < promarkLimit.pulseWidth.min) {
        writeDataLayer(layerElement, 'pulseWidth', promarkLimit.pulseWidth.min);
      } else if (pulseWidth > promarkLimit.pulseWidth.max) {
        writeDataLayer(layerElement, 'pulseWidth', promarkLimit.pulseWidth.max);
      }
    }
  }
};

/**
 * Update all layer configs values due to preset and custom config value change
 */
export const postPresetChange = (): void => {
  // TODO: add test
  console.warn('Post preset change triggered');

  if (postPresetChangeOverride) {
    postPresetChangeOverride();

    return;
  }

  const workarea = useDocumentStore.getState().workarea;
  const allPresets = getAllPresets();

  layerManager.getDocumentLayers().forEach((layer) => {
    const layerElement = layer.getGroup();

    if (!layerElement) return;

    const configName = getData(layerElement, 'configName');
    const preset = allPresets.find((c) => !c.hide && (configName === c.key || configName === c.name));

    if (preset?.isDefault) {
      const layerModule = getData(layerElement, 'module') as LayerModuleType;
      const defaultPreset = getDefaultPreset(preset.key!, workarea, layerModule);

      if (!defaultPreset) {
        // Config exists but preset not found: no preset for module
        writeDataLayer(layerElement, 'configName', undefined);
      } else {
        applyPreset(layerElement, defaultPreset, { applyName: false });
      }
    } else if (preset) {
      applyPreset(layerElement, preset, { applyName: false });
    } else {
      writeDataLayer(layerElement, 'configName', undefined);
    }

    clampLayerConfigLimits(layerElement);
  });
};
