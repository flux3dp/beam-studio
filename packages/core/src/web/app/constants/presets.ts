import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import type { Preset, PresetModel } from '@core/interfaces/ILayerConfig';

/* eslint-disable perfectionist/sort-objects */
// Promark UV 5W (fpm1_2_5): applyPreset leaves the keys a preset omits untouched, so every one sets
// fillDwellTime; only PLA pauses after each line, the others turn it off (negative = off)
export const presets: Record<string, Partial<Record<PresetModel, Partial<Record<LayerModuleType, Preset>>>>> = {
  wood_3mm_cutting: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: {
        fillDwellTime: -50000,
        fillInterval: 0.01,
        frequency: 40,
        repeat: 20,
        speed: 50,
      },
    },
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 100, speed: 6 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 100, speed: 8 },
    },
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 6 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 7 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 15 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 45, speed: 5 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 40, speed: 6 } },
    flv1: { [LayerModule.LASER_UNIVERSAL]: { power: 100, speed: 6 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 8 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 12 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 17 } },
  },
  wood_5mm_cutting: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: {
        fillDwellTime: -50000,
        fillInterval: 0.01,
        frequency: 40,
        repeat: 200,
        speed: 50,
      },
    },
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 100, speed: 3 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 100, speed: 4 },
    },
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 3 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 4 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 45, speed: 10 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, repeat: 2, speed: 4 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 65, speed: 3 } },
    flv1: { [LayerModule.LASER_UNIVERSAL]: { power: 100, speed: 3 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 5 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 8 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 10 } },
  },
  wood_7mm_cutting: {
    ado1: { [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 100, speed: 2 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 45, speed: 5 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 65, speed: 4 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 65, speed: 6 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 65, speed: 8 } },
  },
  wood_8mm_cutting: { fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 65, repeat: 2, speed: 3 } } },
  wood_10mm_cutting: { fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 65, repeat: 3, speed: 3 } } },
  wood_engraving: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 40, speed: 400 },
    },
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 100, speed: 150 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 70, speed: 150 },
    },
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 150 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 150 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 500 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 150 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 300 } },
    flv1: { [LayerModule.LASER_UNIVERSAL]: { power: 100, speed: 150 } },
    fhx2rf_30: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 55,
        speed: 600,
        dpiOverrides: { high: { power: 25 }, detailed: { power: 13 }, ultra: { power: 7 } },
      },
    },
    fhx2rf_60: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 30,
        speed: 600,
        dpiOverrides: { high: { power: 14 }, detailed: { power: 7 }, ultra: { power: 4 } },
      },
    },
    fhx2rf_80: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 25,
        speed: 600,
        dpiOverrides: { high: { power: 12 }, detailed: { power: 6 }, ultra: { power: 3 } },
      },
    },
  },
  wood_plywood_3mm_cutting: { fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 12 } } },
  wood_plywood_5mm_cutting: { fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 4 } } },
  wood_plywood_engraving: { fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 250 } } },
  wood_solid_3mm_cutting: { fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 6 } } },
  wood_solid_5mm_cutting: { fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 50, speed: 4 } } },
  wood_solid_engraving: { fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 300 } } },
  acrylic_3mm_cutting: {
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 8 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 7 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 10 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 4 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 6 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 40, speed: 6 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 6 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 9 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 12 } },
  },
  acrylic_5mm_cutting: {
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 4 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 4 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 59, speed: 3 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, repeat: 2, speed: 5 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 56, speed: 4 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 3 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 3 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 4 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 6 } },
  },
  acrylic_6mm_cutting: {
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 4 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, repeat: 2, speed: 5 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 3 } },
  },
  acrylic_7mm_cutting: {
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 2 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 3 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 4 } },
  },
  acrylic_8mm_cutting: {
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 65, speed: 3 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 50, repeat: 2, speed: 3 } },
  },
  acrylic_10mm_cutting: { fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, repeat: 2, speed: 3 } } },
  acrylic_engraving: {
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 150 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 150 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 13, speed: 500 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 150 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 300 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 300 } },
    fhx2rf_30: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 20,
        speed: 500,
        dpiOverrides: { high: { power: 12 }, detailed: { power: 12 }, ultra: { power: 12 } },
      },
    },
    fhx2rf_60: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 15,
        speed: 500,
        dpiOverrides: { high: { power: 9 }, detailed: { power: 9 }, ultra: { power: 9 } },
      },
    },
    fhx2rf_80: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 10,
        speed: 500,
        dpiOverrides: { high: { power: 6 }, detailed: { power: 6 }, ultra: { power: 6 } },
      },
    },
  },
  acrylic_film_3mm_cutting: { fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 6 } } },
  acrylic_film_5mm_cutting: { fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 65, repeat: 2, speed: 5 } } },
  acrylic_film_engraving: { fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 10, speed: 300 } } },
  black_acrylic_3mm_cutting: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: {
        fillDwellTime: -50000,
        fillInterval: 0.01,
        frequency: 40,
        repeat: 20,
        speed: 10,
      },
    },
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 100, speed: 2 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 100, speed: 4 },
    },
    flv1: { [LayerModule.LASER_UNIVERSAL]: { power: 100, speed: 2 } },
  },
  black_acrylic_5mm_cutting: {
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 100, repeat: 2, speed: 2 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 100, repeat: 1, speed: 2 },
    },
  },
  black_acrylic_engraving: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 40, speed: 2750 },
    },
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 90, speed: 175 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 65, speed: 175 },
      [LayerModule.LASER_1064]: { module: LayerModule.LASER_1064, power: 50, speed: 40 },
    },
    fbm2: { [LayerModule.LASER_1064]: { module: LayerModule.LASER_1064, power: 20, speed: 20 } },
  },
  acrylic_fluorescent_3mm_cutting: {
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 8 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 7 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 10 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 4 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 45, speed: 7 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 40, speed: 6 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 6 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 9 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 12 } },
  },
  acrylic_fluorescent_5mm_cutting: {
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 4 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 4 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 59, speed: 3 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, repeat: 2, speed: 5 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 3 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 3 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 3 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 4 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 6 } },
  },
  acrylic_fluorescent_engraving: {
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 150 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 150 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 13, speed: 500 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 150 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 300 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 300 } },
    fhx2rf_30: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 20,
        speed: 500,
        dpiOverrides: { high: { power: 12 }, detailed: { power: 12 }, ultra: { power: 12 } },
      },
    },
    fhx2rf_60: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 15,
        speed: 500,
        dpiOverrides: { high: { power: 9 }, detailed: { power: 9 }, ultra: { power: 9 } },
      },
    },
    fhx2rf_80: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 10,
        speed: 500,
        dpiOverrides: { high: { power: 6 }, detailed: { power: 6 }, ultra: { power: 6 } },
      },
    },
  },
  acrylic_glitter_3mm_cutting: {
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 8 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 7 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 10 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 4 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 45, speed: 7 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 40, speed: 6 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 6 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 9 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 12 } },
  },
  acrylic_glitter_5mm_cutting: {
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 4 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 4 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 59, speed: 3 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, repeat: 2, speed: 5 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 3 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 3 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 3 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 4 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 6 } },
  },
  acrylic_glitter_engraving: {
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 150 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 150 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 13, speed: 500 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 150 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 300 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 300 } },
    fhx2rf_30: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 20,
        speed: 500,
        dpiOverrides: { high: { power: 12 }, detailed: { power: 12 }, ultra: { power: 12 } },
      },
    },
    fhx2rf_60: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 15,
        speed: 500,
        dpiOverrides: { high: { power: 9 }, detailed: { power: 9 }, ultra: { power: 9 } },
      },
    },
    fhx2rf_80: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 10,
        speed: 500,
        dpiOverrides: { high: { power: 6 }, detailed: { power: 6 }, ultra: { power: 6 } },
      },
    },
  },
  acrylic_sublimation_3mm_cutting: {
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 8 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 7 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 10 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 4 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 45, speed: 7 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 40, speed: 6 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 6 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 9 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 12 } },
  },
  acrylic_sublimation_5mm_cutting: {
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 4 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 4 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 59, speed: 3 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, repeat: 2, speed: 5 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 3 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 3 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 3 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 4 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 6 } },
  },
  acrylic_sublimation_engraving: {
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 150 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 150 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 13, speed: 500 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 150 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 300 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 300 } },
    fhx2rf_30: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 20,
        speed: 500,
        dpiOverrides: { high: { power: 12 }, detailed: { power: 12 }, ultra: { power: 12 } },
      },
    },
    fhx2rf_60: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 15,
        speed: 500,
        dpiOverrides: { high: { power: 9 }, detailed: { power: 9 }, ultra: { power: 9 } },
      },
    },
    fhx2rf_80: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 10,
        speed: 500,
        dpiOverrides: { high: { power: 6 }, detailed: { power: 6 }, ultra: { power: 6 } },
      },
    },
  },
  acrylic_mixed_3mm_cutting: {
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 8 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 7 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 10 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 4 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 45, speed: 7 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 40, speed: 6 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 6 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 9 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 12 } },
  },
  acrylic_mixed_5mm_cutting: {
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 4 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 4 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 59, speed: 3 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, repeat: 2, speed: 5 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 3 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 3 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 3 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 4 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 6 } },
  },
  acrylic_mixed_engraving: {
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 150 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 150 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 13, speed: 500 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 150 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 300 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 300 } },
    fhx2rf_30: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 20,
        speed: 500,
        dpiOverrides: { high: { power: 12 }, detailed: { power: 12 }, ultra: { power: 12 } },
      },
    },
    fhx2rf_60: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 15,
        speed: 500,
        dpiOverrides: { high: { power: 9 }, detailed: { power: 9 }, ultra: { power: 9 } },
      },
    },
    fhx2rf_80: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 10,
        speed: 500,
        dpiOverrides: { high: { power: 6 }, detailed: { power: 6 }, ultra: { power: 6 } },
      },
    },
  },
  acrylic_film_3mm_cutting: {
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 8 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 7 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 10 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 4 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 75, speed: 7 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 40, speed: 6 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 6 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 9 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 12 } },
  },
  acrylic_film_5mm_cutting: {
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 4 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 4 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 59, speed: 3 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, repeat: 2, speed: 5 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 85, speed: 3 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 3 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 3 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 4 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 6 } },
  },
  acrylic_film_engraving: {
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 150 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 150 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 13, speed: 500 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 150 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 300 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 300 } },
    fhx2rf_30: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 80,
        speed: 500,
        dpiOverrides: { high: { power: 12 }, detailed: { power: 12 }, ultra: { power: 12 } },
      },
    },
    fhx2rf_60: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 15,
        speed: 500,
        dpiOverrides: { high: { power: 9 }, detailed: { power: 9 }, ultra: { power: 9 } },
      },
    },
    fhx2rf_80: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 30,
        speed: 500,
        dpiOverrides: { high: { power: 6 }, detailed: { power: 6 }, ultra: { power: 6 } },
      },
    },
  },
  mdf_3mm_cutting: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: {
        fillDwellTime: -50000,
        fillInterval: 0.01,
        frequency: 40,
        repeat: 40,
        speed: 50,
      },
    },
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 100, speed: 4 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 100, speed: 8 },
    },
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 15 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 15 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 15 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 6 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 65, speed: 5 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 65, speed: 8 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 65, speed: 10 } },
  },
  mdf_5mm_cutting: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: {
        fillDwellTime: -50000,
        fillInterval: 0.01,
        frequency: 40,
        repeat: 250,
        speed: 50,
      },
    },
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 100, speed: 2 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 100, speed: 4 },
    },
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 10 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 10 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 10 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 4 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 4 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 6 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 8 } },
  },
  mdf_7mm_cutting: {
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 95, speed: 3 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 95, speed: 4 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 95, speed: 6 } },
  },
  mdf_engraving: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 40, speed: 600 },
    },
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 30, speed: 100 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 70, speed: 100 },
    },
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 500 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 500 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 500 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 250 } },
    fhx2rf_30: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 55,
        speed: 300,
        dpiOverrides: { high: { power: 20 }, detailed: { power: 10 }, ultra: { power: 5 } },
      },
    },
    fhx2rf_60: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 30,
        speed: 300,
        dpiOverrides: { high: { power: 11 }, detailed: { power: 5 }, ultra: { power: 3 } },
      },
    },
    fhx2rf_80: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 25,
        speed: 300,
        dpiOverrides: { high: { power: 9 }, detailed: { power: 5 }, ultra: { power: 2 } },
      },
    },
  },
  bamboo_2mm_cutting: { fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 10, speed: 3 } } },
  bamboo_5mm_cutting: { fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 65, repeat: 2, speed: 5 } } },
  leather_3mm_cutting: {
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 100, speed: 4 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 100, speed: 8 },
    },
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 65, speed: 3 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 4 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 35, speed: 10 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 3 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 10, repeat: 3, speed: 11 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 40, speed: 6 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 65, speed: 6 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 65, speed: 9 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 65, speed: 12 } },
  },
  leather_5mm_cutting: {
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 100, repeat: 2, speed: 3 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 100, repeat: 2, speed: 6 },
    },
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 65, speed: 1 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 2 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 40, speed: 10 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 60, repeat: 2, speed: 3 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 3 } },
  },
  leather_engraving: {
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 30, speed: 100 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 30, speed: 125 },
    },
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 150 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 150 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 300 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 150 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 5, speed: 200 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 300 } },
    fhx2rf_30: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 40,
        speed: 300,
        dpiOverrides: { high: { power: 20 }, detailed: { power: 12 }, ultra: { power: 8 } },
      },
    },
    fhx2rf_60: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 20,
        speed: 300,
        dpiOverrides: { high: { power: 10 }, detailed: { power: 6 }, ultra: { power: 4 } },
      },
    },
    fhx2rf_80: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 20,
        speed: 300,
        dpiOverrides: { high: { power: 10 }, detailed: { power: 6 }, ultra: { power: 4 } },
      },
    },
  },
  leather_faux_3mm_cutting: {
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 100, speed: 4 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 100, speed: 8 },
    },
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 65, speed: 3 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 4 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 35, speed: 10 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 3 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 55, repeat: 3, speed: 10 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 40, speed: 6 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 65, speed: 6 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 65, speed: 9 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 65, speed: 12 } },
  },
  leather_faux_engraving: {
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 30, speed: 100 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 30, speed: 125 },
    },
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 150 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 150 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 300 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 150 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 7, speed: 200 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 300 } },
    fhx2rf_30: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 40,
        speed: 300,
        dpiOverrides: { high: { power: 20 }, detailed: { power: 12 }, ultra: { power: 8 } },
      },
    },
    fhx2rf_60: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 20,
        speed: 300,
        dpiOverrides: { high: { power: 10 }, detailed: { power: 6 }, ultra: { power: 4 } },
      },
    },
    fhx2rf_80: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 20,
        speed: 300,
        dpiOverrides: { high: { power: 10 }, detailed: { power: 6 }, ultra: { power: 4 } },
      },
    },
  },
  denim_1mm_cutting: {
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 100, speed: 14 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 50, speed: 10 },
    },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 15 } },
  },
  fabric_3mm_cutting: {
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 100, speed: 6 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 100, speed: 10 },
    },
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 20 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 35, speed: 20 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 20 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 50, speed: 20 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 25 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 20 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 32 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 42 } },
  },
  fabric_5mm_cutting: {
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 100, speed: 2 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 100, speed: 4 },
    },
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 20 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 35, speed: 20 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 40, speed: 20 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 50, speed: 20 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 20 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 50, speed: 16 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 50, speed: 25 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 50, speed: 34 } },
  },
  fabric_engraving: {
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 30, speed: 125 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 40, speed: 150 },
    },
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 150 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 150 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 250 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 150 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 10, speed: 250 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 250 } },
    fhx2rf_30: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 25,
        speed: 500,
        dpiOverrides: { high: { power: 10 }, detailed: { power: 10 }, ultra: { power: 8 } },
      },
    },
    fhx2rf_60: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 15,
        speed: 500,
        dpiOverrides: { high: { power: 6 }, detailed: { power: 6 }, ultra: { power: 5 } },
      },
    },
    fhx2rf_80: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 10,
        speed: 500,
        dpiOverrides: { high: { power: 4 }, detailed: { power: 4 }, ultra: { power: 3 } },
      },
    },
  },
  slate_engraving: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 40, speed: 70 },
    },
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 50, speed: 100 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 55, speed: 200 },
    },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 45, speed: 300 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 45, speed: 500 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 40, speed: 150 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 300 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 500 } },
    fhx2rf_30: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 70,
        speed: 500,
        dpiOverrides: { high: { power: 40 }, detailed: { power: 30 }, ultra: { power: 30 } },
      },
    },
    fhx2rf_60: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 40,
        speed: 500,
        dpiOverrides: { high: { power: 23 }, detailed: { power: 17 }, ultra: { power: 17 } },
      },
    },
    fhx2rf_80: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 30,
        speed: 500,
        dpiOverrides: { high: { power: 17 }, detailed: { power: 13 }, ultra: { power: 13 } },
      },
    },
  },
  rubber_bw_engraving: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 40, speed: 225 },
    },
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 100, speed: 15 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 100, speed: 25 },
    },
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 45, speed: 130 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 40, speed: 150 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 50, speed: 200 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 50, speed: 100 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 100 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 45, speed: 300 } },
    fhx2rf_30: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 60,
        speed: 100,
        dpiOverrides: { high: { power: 45 }, detailed: { power: 35 }, ultra: { power: 30 } },
      },
    },
    fhx2rf_60: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 35,
        speed: 100,
        dpiOverrides: { high: { power: 26 }, detailed: { power: 20 }, ultra: { power: 18 } },
      },
    },
    fhx2rf_80: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 25,
        speed: 100,
        dpiOverrides: { high: { power: 19 }, detailed: { power: 15 }, ultra: { power: 13 } },
      },
    },
  },
  glass_bw_engraving: {
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 40, speed: 20 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 40, speed: 30 },
    },
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 150 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 150 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 150 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 35, speed: 150 } },
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 250 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 35, speed: 150 } },
    fhx2rf_30: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 50,
        speed: 600,
        dpiOverrides: { high: { power: 35 }, detailed: { power: 30 }, ultra: { power: 25 } },
      },
    },
    fhx2rf_60: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 30,
        speed: 600,
        dpiOverrides: { high: { power: 21 }, detailed: { power: 18 }, ultra: { power: 15 } },
      },
    },
    fhx2rf_80: {
      [LayerModule.LASER_UNIVERSAL]: {
        power: 20,
        speed: 600,
        dpiOverrides: { high: { power: 14 }, detailed: { power: 12 }, ultra: { power: 10 } },
      },
    },
  },
  steel_engraving_spray_engraving: {
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 50, speed: 120 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 50, speed: 140 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 50, speed: 80 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 150 } },
  },
  stainless_steel_bw_engraving_diode: { fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 100, speed: 10 } } },
  metal_bw_engraving: {
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 100, speed: 20 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 90, speed: 20 },
    },
  },
  sticker_kiss_cut: {
    fbm2: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 30 } },
  },
  // 1064
  gold_engraving: {
    ado1: { [LayerModule.LASER_1064]: { module: LayerModule.LASER_1064, power: 95, speed: 10 } },
    fbm2: { [LayerModule.LASER_1064]: { module: LayerModule.LASER_1064, power: 95, speed: 10 } },
  },
  brass_engraving: {
    ado1: { [LayerModule.LASER_1064]: { module: LayerModule.LASER_1064, power: 85, speed: 30 } },
    fbm2: { [LayerModule.LASER_1064]: { module: LayerModule.LASER_1064, power: 45, speed: 30 } },
  },
  ti_engraving: {
    ado1: { [LayerModule.LASER_1064]: { module: LayerModule.LASER_1064, power: 75, speed: 30 } },
    fbm2: { [LayerModule.LASER_1064]: { module: LayerModule.LASER_1064, power: 45, speed: 30 } },
  },
  stainless_steel_engraving: {
    ado1: { [LayerModule.LASER_1064]: { module: LayerModule.LASER_1064, power: 90, speed: 20 } },
    fbm2: { [LayerModule.LASER_1064]: { module: LayerModule.LASER_1064, power: 70, speed: 20 } },
  },
  aluminum_engraving: {
    ado1: { [LayerModule.LASER_1064]: { module: LayerModule.LASER_1064, power: 80, speed: 20 } },
    fbm2: { [LayerModule.LASER_1064]: { module: LayerModule.LASER_1064, power: 20, speed: 10 } },
  },
  silver_engraving: {
    ado1: { [LayerModule.LASER_1064]: { module: LayerModule.LASER_1064, power: 95, speed: 20 } },
    fbm2: { [LayerModule.LASER_1064]: { module: LayerModule.LASER_1064, power: 95, speed: 20 } },
  },
  iron_engraving: {
    ado1: { [LayerModule.LASER_1064]: { module: LayerModule.LASER_1064, power: 90, speed: 20 } },
    fbm2: { [LayerModule.LASER_1064]: { module: LayerModule.LASER_1064, power: 90, speed: 20 } },
  },
  // end 1064
  // promark
  metal_engraving: { fpm1: { [LayerModule.LASER_UNIVERSAL]: { power: 100, speed: 1200 } } },
  aluminum_light: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 70, speed: 600 },
    },
    fpm1_0_20: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 27, power: 90, speed: 3500 } },
    fpm1_0_30: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 30, power: 72, speed: 3500 } },
    fpm1_0_50: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 45, power: 55, speed: 3500 } },
    fpm1_1_20: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 25, power: 55, pulseWidth: 350, speed: 3000 },
    },
    fpm1_1_60: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 40, power: 50, pulseWidth: 500, speed: 5000 },
    },
    fpm1_1_100: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 55, power: 55, pulseWidth: 500, speed: 4000 },
    },
  },
  stainless_steel_light: {
    fpm1_0_20: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 27, power: 50, speed: 4500 } },
    fpm1_0_30: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 30, power: 40, speed: 4500 } },
    fpm1_0_50: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 45, power: 50, speed: 2000 } },
    fpm1_1_20: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 25, power: 20, pulseWidth: 350, speed: 2000 },
    },
    fpm1_1_60: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 40, power: 30, pulseWidth: 500, speed: 2000 },
    },
    fpm1_1_100: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 55, power: 30, pulseWidth: 500, speed: 4000 },
    },
  },
  stainless_steel_dark: {
    fpm1_0_20: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 27, power: 10, speed: 300 } },
    fpm1_0_30: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 30, power: 8, speed: 300 } },
    fpm1_0_50: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 45, power: 20, speed: 400 } },
    fpm1_1_20: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 25, power: 30, pulseWidth: 350, speed: 150 },
    },
    fpm1_1_60: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 40, power: 50, pulseWidth: 500, speed: 500 },
    },
    fpm1_1_100: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 55, power: 30, pulseWidth: 100, speed: 500 },
    },
  },
  brass_light: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 40, speed: 1000 },
    },
    fpm1_0_20: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 27, power: 90, speed: 1500 } },
    fpm1_0_30: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 30, power: 72, speed: 1500 } },
    fpm1_0_50: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 45, power: 55, speed: 3000 } },
    fpm1_1_20: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 25, power: 45, pulseWidth: 200, speed: 2000 },
    },
    fpm1_1_60: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 40, power: 50, pulseWidth: 500, speed: 1000 },
    },
    fpm1_1_100: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 55, power: 75, pulseWidth: 500, speed: 1500 },
    },
  },
  brass_dark: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 40, speed: 70 },
    },
    fpm1_0_50: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 45, power: 90, speed: 700 } },
    fpm1_1_20: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 25, power: 80, pulseWidth: 350, speed: 500 },
    },
    fpm1_1_60: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 40, power: 100, pulseWidth: 300, speed: 700 },
    },
    fpm1_1_100: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 55, power: 100, pulseWidth: 300, speed: 900 },
    },
  },
  copper: {
    fpm1_0_50: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 45, power: 90, speed: 3000 } },
    fpm1_1_20: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 25, power: 90, pulseWidth: 350, speed: 1000 },
    },
    fpm1_1_60: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 40, power: 90, pulseWidth: 150, speed: 1000 },
    },
    fpm1_1_100: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 55, power: 100, pulseWidth: 125, speed: 4000 },
    },
  },
  titanium_light: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 100, speed: 1900 },
    },
    fpm1_0_20: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 27, power: 55, speed: 2500 } },
    fpm1_0_30: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 30, power: 44, speed: 2500 } },
    fpm1_0_50: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 45, power: 30, speed: 2000 } },
    fpm1_1_20: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 25, power: 60, pulseWidth: 350, speed: 800 },
    },
    fpm1_1_60: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.005, frequency: 40, power: 20, pulseWidth: 500, speed: 2000 },
    },
    fpm1_1_100: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.05, frequency: 55, power: 30, pulseWidth: 500, speed: 1000 },
    },
  },
  titanium_dark: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 50, speed: 70 },
    },
    fpm1_0_20: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 27, power: 100, speed: 700 } },
    fpm1_0_30: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 30, power: 80, speed: 700 } },
    fpm1_0_50: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.005, frequency: 45, power: 55, speed: 1500 } },
    fpm1_1_20: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 25, power: 80, pulseWidth: 350, speed: 1000 },
    },
    fpm1_1_60: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.005, frequency: 40, power: 50, pulseWidth: 500, speed: 2000 },
    },
    fpm1_1_100: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.05, frequency: 55, power: 80, pulseWidth: 500, speed: 1000 },
    },
  },
  white_abs: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 170, speed: 3000 },
    },
    fpm1_0_20: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 27, power: 30, speed: 4000 } },
    fpm1_0_30: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 30, power: 24, speed: 4000 } },
    fpm1_0_50: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 45, power: 15, speed: 4000 } },
    fpm1_1_20: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.05, frequency: 25, power: 40, pulseWidth: 350, speed: 500 },
    },
    fpm1_1_60: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.05, frequency: 40, power: 30, pulseWidth: 500, speed: 1500 },
    },
    fpm1_1_100: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.05, frequency: 30, power: 100, pulseWidth: 500, speed: 3000 },
    },
  },
  black_abs: {
    fpm1_0_20: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.05, frequency: 27, power: 20, speed: 5000 } },
    fpm1_0_30: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.05, frequency: 30, power: 16, speed: 5000 } },
    fpm1_0_50: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.05, frequency: 45, power: 15, speed: 700 } },
    fpm1_1_20: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 25, power: 25, pulseWidth: 350, speed: 4000 },
    },
    fpm1_1_60: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.05, frequency: 40, power: 20, pulseWidth: 500, speed: 2500 },
    },
    fpm1_1_100: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.05, frequency: 55, power: 20, pulseWidth: 500, speed: 2500 },
    },
  },
  opaque_acrylic: {
    fpm1_0_20: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 27, power: 30, speed: 5000 } },
    fpm1_0_30: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 30, power: 24, speed: 5000 } },
    fpm1_0_50: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.05, frequency: 45, power: 15, speed: 1500 } },
    fpm1_1_20: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 25, power: 15, pulseWidth: 350, speed: 4000 },
    },
    fpm1_1_60: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.05, frequency: 40, power: 35, pulseWidth: 100, speed: 1000 },
    },
    fpm1_1_100: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.05, frequency: 55, power: 100, pulseWidth: 500, speed: 3500 },
    },
  },
  stone: {
    fpm1_0_20: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 27, power: 90, speed: 1000 } },
    fpm1_0_30: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.01, frequency: 30, power: 72, speed: 1000 } },
    fpm1_0_50: { [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.05, frequency: 45, power: 30, speed: 250 } },
    fpm1_1_20: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.05, frequency: 25, power: 60, pulseWidth: 350, speed: 500 },
    },
    fpm1_1_60: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.05, frequency: 40, power: 40, pulseWidth: 400, speed: 850 },
    },
    fpm1_1_100: {
      [LayerModule.LASER_UNIVERSAL]: { fillInterval: 0.05, frequency: 330, power: 25, pulseWidth: 500, speed: 2500 },
    },
  },
  // Promark UV 5W, 2D (2026-10 measurements; frequencies below 40kHz raised to 40). Inner
  // engraving has a preset model of its own, so none of these show there
  copper_dark: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 40, speed: 70 },
    },
  },
  copper_light: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 40, speed: 1500 },
    },
  },
  stainless_steel_304_dark: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 40, speed: 100 },
    },
  },
  stainless_steel_304_light: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 70, speed: 1600 },
    },
  },
  stainless_steel_430_dark: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 40, speed: 100 },
    },
  },
  stainless_steel_430_light: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 70, speed: 1800 },
    },
  },
  galvanized_steel_dark: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 100, speed: 70 },
    },
  },
  galvanized_steel_light: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 110, speed: 1100 },
    },
  },
  pu_leather_engraving: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 40, speed: 1700 },
    },
  },
  natural_leather_engraving: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 40, speed: 1800 },
    },
  },
  dark_brown_leather_engraving: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 40, speed: 1000 },
    },
  },
  light_brown_leather_engraving: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 40, speed: 700 },
    },
  },
  light_brown_leather_1mm_cutting: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: {
        fillDwellTime: -50000,
        fillInterval: 0.01,
        frequency: 40,
        repeat: 10,
        speed: 75,
      },
    },
  },
  canvas_engraving: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 40, speed: 1000 },
    },
  },
  canvas_0_8mm_cutting: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 40, repeat: 4, speed: 50 },
    },
  },
  nonwoven_fabric_engraving: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 40, speed: 2700 },
    },
  },
  nonwoven_fabric_3mm_cutting: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 40, repeat: 3, speed: 50 },
    },
  },
  rubber_2mm_cutting: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: {
        fillDwellTime: -50000,
        fillInterval: 0.01,
        frequency: 40,
        repeat: 150,
        speed: 50,
      },
    },
  },
  pla_engraving: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: 50000, fillInterval: 0.01, frequency: 40, speed: 300 },
    },
  },
  pvc_dark: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 110, speed: 10000 },
    },
  },
  pvc_light: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 110, speed: 2200 },
    },
  },
  nylon_engraving: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 110, speed: 3200 },
    },
  },
  silicone_engraving: {
    fpm1_2_5: {
      [LayerModule.LASER_UNIVERSAL]: { fillDwellTime: -50000, fillInterval: 0.01, frequency: 40, speed: 200 },
    },
  },
  // inner engraving (Promark UV), measured on K9 crystal (2026-10). Mode-specific: switching a
  // layer's mode keeps its frequency, these are how to get the matching set. applyPreset leaves the
  // keys a preset omits untouched, so each one sets every option of its mode (solid, adaptive spacing)
  k9_crystal_contour_dot: {
    fpm1_inner_engraving: {
      [LayerModule.LASER_UNIVERSAL]: {
        dottingTime: 150,
        frequency: 110,
        stlMode: 'dot',
        stlPointSpacing: 0.03,
        stlSolid: false,
      },
    },
  },
  k9_crystal_contour_line: {
    fpm1_inner_engraving: {
      [LayerModule.LASER_UNIVERSAL]: {
        frequency: 90,
        speed: 180,
        stlLayerSpacing: 0.04,
        stlMinLayerSpacing: 0,
        stlMode: 'line',
      },
    },
  },
  k9_crystal_solid_dot: {
    fpm1_inner_engraving: {
      [LayerModule.LASER_UNIVERSAL]: {
        dottingTime: 150,
        frequency: 110,
        stlLayerSpacing: 0.04,
        stlMode: 'dot',
        stlPointSpacing: 0.04,
        stlSolid: true,
      },
    },
  },
  // end promark
  // printing
  wood_printing: {
    ado1: { [LayerModule.PRINTER]: { ink: 2, module: LayerModule.PRINTER, multipass: 3, speed: 60 } },
    fbm2: { [LayerModule.PRINTER_4C]: { ink: 60, speed: 15 } },
  },
  mdf_printing: { fbm2: { [LayerModule.PRINTER_4C]: { ink: 70, speed: 15 } } },
  sticker_printing: { fbm2: { [LayerModule.PRINTER_4C]: { ink: 75, speed: 15 } } },
  cardstock_printing: {
    ado1: { [LayerModule.PRINTER]: { ink: 2, module: LayerModule.PRINTER, multipass: 3, speed: 60 } },
  },
  cardboard_printing: {
    fbm2: { [LayerModule.PRINTER_4C]: { ink: 70, speed: 15 } },
  },
  bamboo_printing: {
    ado1: { [LayerModule.PRINTER]: { ink: 2, module: LayerModule.PRINTER, multipass: 3, speed: 60 } },
    fbm2: { [LayerModule.PRINTER_4C]: { ink: 70, speed: 15 } },
  },
  canvas_printing: {
    ado1: { [LayerModule.PRINTER]: { ink: 3, module: LayerModule.PRINTER, multipass: 4, speed: 60 } },
    fbm2: { [LayerModule.PRINTER_4C]: { ink: 90, speed: 15 } },
  },
  leather_printing: { fbm2: { [LayerModule.PRINTER_4C]: { ink: 70, speed: 15 } } },
  fabric_printing: {
    ado1: { [LayerModule.PRINTER]: { ink: 3, module: LayerModule.PRINTER, multipass: 3, speed: 60 } },
  },
  glass_printing: { ado1: { [LayerModule.PRINTER]: { ink: 3, module: LayerModule.PRINTER, multipass: 4, speed: 30 } } },
  cork_printing: { ado1: { [LayerModule.PRINTER]: { ink: 2, module: LayerModule.PRINTER, multipass: 3, speed: 60 } } },
  flat_stone_printing: {
    ado1: { [LayerModule.PRINTER]: { ink: 3, module: LayerModule.PRINTER, multipass: 3, speed: 60 } },
  },
  acrylic_printing: {
    ado1: { [LayerModule.PRINTER]: { ink: 2, module: LayerModule.PRINTER, multipass: 4, speed: 30 } },
  },
  pc_printing: { ado1: { [LayerModule.PRINTER]: { ink: 2, module: LayerModule.PRINTER, multipass: 4, speed: 30 } } },
  stainless_steel_printing: {
    ado1: { [LayerModule.PRINTER]: { ink: 3, module: LayerModule.PRINTER, multipass: 4, speed: 30 } },
  },
  gloss_leather_printing: {
    ado1: { [LayerModule.PRINTER]: { ink: 3, module: LayerModule.PRINTER, multipass: 3, speed: 60 } },
  },
  // end printing
};
/* eslint-enable perfectionist/sort-objects */

export default presets;
