import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import type { PresetTable } from '@core/app/constants/presets';

/**
 * Presets that exist only in the Material Browser. presets.ts is what the legacy
 * laser-config dropdown lists, so keys introduced for the browser go here and never
 * reach legacy mode. Same shape and PM CSV workflow as presets.ts.
 *
 * A key may also exist in presets.ts for other models (wood_solid_*, acrylic_film_* carry
 * fbm2 there): the tables merge per model and presets.ts wins, so a model scope lives in
 * exactly one of the two (enforced by index.spec.ts).
 */
/* eslint-disable perfectionist/sort-objects */
export const materialBrowserPresets: PresetTable = {
  canvas_1mm_cutting: {
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 20 } },
  },
  cardboard_2mm_cutting: {
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 70, speed: 7 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 40, speed: 10 },
    },
  },
  'cardboard_7.5mm_cutting': {
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 100, speed: 2 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 90, speed: 8 },
    },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 50, speed: 5 } },
  },
  'grey_cardboard_1.5mm_cutting': {
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 40, speed: 7 } },
  },
  hinoki_10mm_cutting: {
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 65, speed: 3 } },
  },
  hinoki_5mm_cutting: {
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 5 } },
  },
  mdf_9mm_cutting: {
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 69, repeat: 2, speed: 2 } },
  },
  wood_solid_3mm_cutting: {
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 100, speed: 4 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 100, speed: 8 },
    },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 15 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 35, speed: 3 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 35, speed: 7 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 7 } },
  },
  wood_solid_5mm_cutting: {
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 100, speed: 2 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 100, speed: 4 },
    },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 50, speed: 5 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 35, speed: 3 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 35, speed: 7 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 7 } },
  },
  wood_solid_engraving: {
    ado1: {
      [LayerModule.LASER_10W_DIODE]: { module: LayerModule.LASER_10W_DIODE, power: 80, speed: 100 },
      [LayerModule.LASER_20W_DIODE]: { module: LayerModule.LASER_20W_DIODE, power: 70, speed: 100 },
    },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 500 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 300 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 250 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 10, speed: 250 } },
  },
  acrylic_film_3mm_cutting: {
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 8 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 7 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 10 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 4 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 40, speed: 6 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 45, speed: 3 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 70, speed: 9 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 50, speed: 9 } },
  },
  acrylic_film_5mm_cutting: {
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 4 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 4 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 59, speed: 3 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 5 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 3 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 2 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 80, speed: 6 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 6 } },
  },
  acrylic_film_engraving: {
    fbb1b: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 150 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 150 } },
    fbb2: { [LayerModule.LASER_UNIVERSAL]: { power: 13, speed: 500 } },
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 150 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 300 } },
    fhx2rf_30: { [LayerModule.LASER_UNIVERSAL]: { power: 100, speed: 500 } },
    fhx2rf_60: { [LayerModule.LASER_UNIVERSAL]: { power: 35, speed: 300 } },
    fhx2rf_80: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 300 } },
  },
  jpp_rowmark_lasermax_engraving_plastic_1_16in_engraving: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 300 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 279.4 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 660.4 } },
  },
  jpp_rowmark_lasermax_engraving_plastic_1_16in_cutting: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 14 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 16 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 14 } },
  },
  jpp_rowmark_lasermax_engraving_plastic_1_8in_engraving: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 300 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 279.4 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 660.4 } },
  },
  jpp_rowmark_lasermax_engraving_plastic_1_8in_cutting: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 6 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 11.9 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 35, speed: 6.9 } },
  },
  jpp_rowmark_ada_alternative_engraving_plastic_1_32in_engraving: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 300 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 299.7 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 899.2 } },
  },
  jpp_rowmark_ada_alternative_engraving_plastic_1_32in_cutting: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 16 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 16 } },
  },
  jpp_rowmark_ada_alternative_engraving_plastic_1_16in_engraving: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 300 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 299.7 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 899.2 } },
  },
  jpp_rowmark_ada_alternative_engraving_plastic_1_16in_cutting: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 14 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 40, speed: 16 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 14 } },
  },
  jpp_rowmark_ada_alternative_engraving_plastic_1_8in_engraving: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 300 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 299.7 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 899.2 } },
  },
  jpp_rowmark_ada_alternative_engraving_plastic_1_8in_cutting: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 6 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 11.9 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 35, speed: 6.9 } },
  },
  'jpp_rowmark_flexibrass_.020_engraving_plastic_0_020in_engraving': {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 300 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 279.4 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 899.2 } },
  },
  'jpp_rowmark_flexibrass_.020_engraving_plastic_0_020in_cutting': {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 16 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 16 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 9.9 } },
  },
  jpp_craft_plastic_sheet_plastic_0_025in_engraving: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 300 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 200.7 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 899.2 } },
  },
  jpp_craft_plastic_sheet_plastic_0_025in_cutting: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 16 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 16 } },
  },
  jpp_rowmark_colorhues_cast_acrylic_0_080in_engraving: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 300 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 299.7 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 20, speed: 660.4 } },
  },
  jpp_rowmark_colorhues_cast_acrylic_0_080in_cutting: {
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 9.9 } },
  },
  jpp_rowmark_colorhues_cast_acrylic_1_8in_engraving: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 300 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 299.7 } },
  },
  jpp_rowmark_colorhues_cast_acrylic_1_8in_cutting: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 6 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 50, speed: 7.6 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 9.9 } },
  },
  jpp_rowmark_colorhues_cast_acrylic_1_4in_engraving: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 300 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 299.7 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 35, speed: 609.6 } },
  },
  jpp_rowmark_colorhues_cast_acrylic_1_4in_cutting: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 65, speed: 4 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 4.8 } },
  },
  jpp_rowmark_colorhues_glitter_cast_acrylic_1_8in_engraving: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 300 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 299.7 } },
  },
  jpp_rowmark_colorhues_glitter_cast_acrylic_1_8in_cutting: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 4 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 50, speed: 7.6 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 5.8 } },
  },
  jpp_translucent_cast_acrylic_1_8in_engraving: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 300 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 299.7 } },
  },
  jpp_translucent_cast_acrylic_1_8in_cutting: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 6 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 50, speed: 7.6 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 9.9 } },
  },
  jpp_translucent_cast_acrylic_1_4in_engraving: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 45, speed: 175 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 299.7 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 35, speed: 609.6 } },
  },
  jpp_translucent_cast_acrylic_1_4in_cutting: {
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 4.8 } },
  },
  jpp_solid_cast_acrylic_1_8in_engraving: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 300 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 299.7 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 35, speed: 609.6 } },
  },
  jpp_solid_cast_acrylic_1_8in_cutting: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 6 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 50, speed: 7.6 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 5.8 } },
  },
  jpp_solid_cast_acrylic_1_4in_engraving: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 45, speed: 175 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 299.7 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 35, speed: 609.6 } },
  },
  jpp_solid_cast_acrylic_1_4in_cutting: {
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 4.8 } },
  },
  jpp_fluorescent_cast_acrylic_1_8in_engraving: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 300 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 299.7 } },
  },
  jpp_fluorescent_cast_acrylic_1_8in_cutting: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 6 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 50, speed: 7.6 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 9.9 } },
  },
  jpp_sublimation_cast_acrylic_157in_engraving: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 45, speed: 175 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 299.7 } },
  },
  jpp_sublimation_cast_acrylic_157in_cutting: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 6 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 4.8 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 55, speed: 9.9 } },
  },
  jpp_rowmark_colorshop_wood_1_8in_engraving: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 40, speed: 300 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 40, speed: 299.7 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 381 } },
  },
  jpp_rowmark_colorshop_wood_1_8in_cutting: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 8 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 14 } },
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 5.8 } },
  },
  jpp_saddle_collection_leather_like_sheet_046in_engraving: {
    fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 175 } },
    fbb1p: { [LayerModule.LASER_UNIVERSAL]: { power: 25, speed: 200.7 } },
  },
  jpp_rowmark_durmark_1_16in_engraving: {
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 40, speed: 500 } },
  },
  jpp_rowmark_durmark_1_16in_cutting: {
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 14 } },
  },
  jpp_rowmark_lasermag_nain_engraving: {
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 900 } },
  },
  jpp_ipi_laser_tuff_1_16in_engraving: {
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 45, speed: 500 } },
  },
  jpp_ipi_laser_tuff_1_16in_cutting: {
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 30, speed: 14 } },
  },
  jpp_single_sided_sublimation_hardboard_nain_cutting: {
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 60, speed: 7.62 } },
  },
  jpp_chromaluxe_wood_sheet_nain_engraving: {
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 35, speed: 600 } },
  },
  jpp_chromaluxe_wood_sheet_nain_cutting: {
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 50, speed: 8 } },
  },
  jpp_alumamark_products_0_020in_engraving: {
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 310 } },
  },
  jpp_rowmark_ultragrave_1_16in_engraving: {
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 15, speed: 381 } },
  },
  jpp_rowmark_ultragrave_1_16in_cutting: {
    fhexa1: { [LayerModule.LASER_UNIVERSAL]: { power: 35, speed: 7.62 } },
  },
};
/* eslint-enable perfectionist/sort-objects */
