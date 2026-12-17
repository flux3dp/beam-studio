import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import type { LaserType, mopaWatts, promarkWatts, uvWatts } from '@core/app/constants/promark-constants';
import type { EngraveDpiOption } from '@core/app/constants/resolutions';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import type { Hexa2RfWatt } from '@core/helpers/device/deviceStore';

type MetaConfig = {
  clipRect: string; // x y w h
  color: string;
  configName: string;
  /** Material Browser: applied material id (authoritative new-mode ref; configName kept as legacy shadow) */
  materialId: string;
  module: LayerModuleType;
  /** Material Browser: applied preset id */
  presetId: string;
  ref: boolean;
};

type CommonConfig = {
  backlash: number;
  /** use the layer's backlash instead of the backends' default one */
  backlashOverride: boolean;
  /**
   * layer level minimum engraving/printing padding, mm. With minPaddingOverride it replaces the
   * backends' default, without it the larger of the two is used (so 0 does nothing)
   */
  minPadding: number;
  minPaddingOverride: boolean;
  repeat: number;
};

type LaserConfig = {
  /** layer level acc override, mm/s^2, 0 for not override */
  accX: number;
  accY: number;
  /** 0-100, percentage */
  airAssist: number;
  /** Merge overlapping straight cuts once per layer pass in prepared jobs. */
  commonLine: boolean;
  diode: number;
  dpi: EngraveDpiOption;
  focus: number;
  focusStep: number;
  height: number;
  highQuality: boolean;
  /** Full kerf width in mm. The prepared job uses half on each side. */
  kerf: number;
  /** laser control frequency in kHz, 0 for machine default, fcode v2 CO2 models only */
  laserFrequency: number;
  minPower: number;
  oneWayEngraving: boolean;
  oneWayEngravingReverse: boolean;
  power: number;
  speed: number;
  /** engraving texture on/off */
  texture: boolean;
  /** 1 for random, 2 for stripe */
  textureMode: number;
  /** random noise intensity, percentage of full gray scale */
  textureRandomIntensity: number;
  /** stripe angle in degrees, CCW from +x axis */
  textureStripeAngle: number;
  /** stripe intensity, 0-100 percentage */
  textureStripeIntensity: number;
  /** stripe interval in mm, perpendicular spacing */
  textureStripeInterval: number;
  /** layer level travel speed, mm/s, 0 for not override, not for promark */
  travelSpeed: number;
  zStep: number;
};

type CurveEngravingConfig = {
  ceZHighSpeed: boolean;
};

type SCurveConfigs = {
  scA0: number;
  scAMax: number;
  scEnable: boolean;
  scJerk: number;
  scoreOnly: boolean;
};

type PrintingConfig = {
  amAngleMap: Record<'c' | 'k' | 'm' | 'y', number> | undefined;
  amDensity: number;
  blendKWithCmy: boolean;
  colorCurvesMap: Record<'c' | 'k' | 'm' | 'y', number[]> | undefined;
  cRatio: number;
  fullcolor: boolean;
  halftone: number;
  /**
   * 1 ~ 9 for ador Printer, 0 ~ 100 for 4c Printer.
   */
  ink: number;
  kRatio: number;
  mRatio: number;
  multipass: number;
  /**
   * 1 for left, 2 for right, 3 for both
   */
  nozzleMode: number;
  /**
   * nozzle offset x of right relative to left, the real print x will be x - nozzleOffsetX
   */
  nozzleOffsetX: number;
  /**
   * nozzle offset y of left relative to right, the real print y will be y - nozzleOffsetY
   */
  nozzleOffsetY: number;
  /**
   * Per-layer override (px slice rows) for the global printing bottom padding, no default value
   */
  printingBotPadding: number;
  printingSpeed: number;
  printingStrength: number;
  /**
   * Per-layer override (px slice rows) for the global printing top padding, no default value
   */
  printingTopPadding: number;
  refreshInterval: number;
  refreshThreshold: number;
  split: boolean;
  wInk: number;
  wMultipass: number;
  wRepeat: number;
  wSpeed: number;
  yRatio: number;
};

/**
 * Configs for uv module.
 */
type UVConfig = {
  interpolation: number;
  rightPadding: number;
  uvCuringAfter: boolean;
  uvCuringRepeat: number;
  uvPrintingRepeat: number;
  uvStrength: number;
  uvXStep: number;
};

type PromarkConfig = {
  biDirectional: boolean;
  crossHatch: boolean;
  dottingTime: number;
  fillAngle: number;
  /** subtract the scan line's own marking time from fillDwellTime */
  fillDwellAdaptive: boolean;
  /** us, pause after each fill scan line, negative to disable */
  fillDwellTime: number;
  /** engrave the fill scan lines in an interleaved order instead of side by side */
  fillInterleave: boolean;
  fillInterval: number;
  focusReverse: boolean;
  focusStepReverse: boolean;
  frequency: number;
  pulseWidth: number; // Mopa only
  qPulseWidth: number; // UV only
  wobbleDiameter: number;
  wobbleStep: number;
};

/** Inner engraving (3D objects), written on the layer only while the mode is active */
type InnerEngravingConfig = {
  /** mm, scan-line interval of the top and bottom face fill */
  stlCapInterval: number;
  /** line mode only: also fill the horizontal faces (every face looking straight up or down) */
  stlFillCaps: boolean;
  /** mm, Z step in line mode, inward-shell step in solid dot mode */
  stlLayerSpacing: number;
  /** mm, > 0 opts line-mode slicing into adaptive spacing down to this value, 0 for off */
  stlMinLayerSpacing: number;
  stlMode: 'dot' | 'line';
  /** mm, blue-noise dot distance on a surface, and the dot pitch of a photo */
  stlPointSpacing: number;
  /** dot mode only: also dot inward shells */
  stlSolid: boolean;
};

export type ConfigKeyTypeMap = CommonConfig &
  CurveEngravingConfig &
  InnerEngravingConfig &
  LaserConfig &
  MetaConfig &
  PrintingConfig &
  PromarkConfig &
  SCurveConfigs &
  UVConfig;

export type ConfigKey = keyof ConfigKeyTypeMap;

export interface ConfigItem<T> {
  hasMultiValue?: boolean;
  value: T;
}

// Used for ConfigPanel, selected layer(s) config
export type ILayerConfig = {
  [key in keyof ConfigKeyTypeMap]: ConfigItem<ConfigKeyTypeMap[key]>;
};

// Saved parameters, containing presets and user saved configs
export type Preset = Partial<ConfigKeyTypeMap> & {
  /**
   * Per-dpi overrides merged on top of the base values at apply time (see applyPreset).
   * Each entry is a partial delta; any dpi not listed falls back to the base values on this preset.
   */
  dpiOverrides?: Partial<Record<EngraveDpiOption, Partial<ConfigKeyTypeMap>>>;
  hide?: boolean;
  isDefault?: boolean;
  key?: string;
  module?: LayerModuleType;
  name?: string;
};

type TPromarkDesktop = `${LaserType.Desktop}_${(typeof promarkWatts)[number]}`;
type TPromarkMopa = `${LaserType.MOPA}_${(typeof mopaWatts)[number]}`;
type TPromarkUV = `${LaserType.UV}_${(typeof uvWatts)[number]}`;

/** `fpm1_inner_engraving`: an inner engraving document has presets of its own, see getPresetModel */
export type PromarkModel = 'fpm1_inner_engraving' | `fpm1_${TPromarkDesktop | TPromarkMopa | TPromarkUV}`;
export type FHX2RFPresetModel = `fhx2rf_${Hexa2RfWatt}`;
export type PresetModel = `fbg1_${10 | 20}` | FHX2RFPresetModel | PromarkModel | WorkAreaModel;
