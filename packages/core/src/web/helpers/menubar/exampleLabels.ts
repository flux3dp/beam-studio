import i18n from '@core/helpers/i18n';
import type { ExampleFileKey } from '@core/helpers/menubar/exampleFiles';
import type { ILang } from '@core/interfaces/ILang';

// Kept apart from exampleFiles.ts so the menus can use the labels without loading the import code.
type MenuLang = ILang['topbar']['menu'];

// The labels the File menus show for each example; a loaded example is named after it.
const exampleLabels: Record<ExampleFileKey, (t: MenuLang) => string> = {
  EXAMPLE_FILE_BEAMO_2: () => 'beamo II',
  IMPORT_ACRYLIC_FOCUS_PROBE: (t) => t.import_acrylic_focus_probe,
  IMPORT_BEAMBOX_2_FOCUS_PROBE: (t) => t.import_beambox_2_focus_probe,
  IMPORT_EXAMPLE: (t) => t.import_hello_beamo,
  IMPORT_EXAMPLE_ADOR_LASER: (t) => t.import_ador_laser_example,
  IMPORT_EXAMPLE_ADOR_PRINT_FULL: (t) => t.import_ador_printing_example_full,
  IMPORT_EXAMPLE_ADOR_PRINT_SINGLE: (t) => t.import_ador_printing_example_single,
  IMPORT_EXAMPLE_BEAMBOX_2: (t) => t.import_beambox_2_example,
  IMPORT_EXAMPLE_BEAMO_2_LASER: (t) => t.import_beamo_2_laser_example,
  IMPORT_EXAMPLE_BEAMO_2_PRINT: (t) => t.import_beamo_2_printing_example,
  IMPORT_EXAMPLE_BEAMO_2_PRINT_TEST: (t) => t.import_beamo_2_printing_test,
  IMPORT_EXAMPLE_HEXA: (t) => t.import_hexa_example,
  IMPORT_EXAMPLE_HEXA_RF: (t) => t.import_hexa_rf_example,
  IMPORT_EXAMPLE_PROMARK: (t) => t.import_promark_example,
  IMPORT_EXAMPLE_PROMARK_ENGRAVING_1: (t) => t.import_promark_engraving_example_1,
  IMPORT_EXAMPLE_PROMARK_ENGRAVING_2: (t) => t.import_promark_engraving_example_2,
  IMPORT_EXAMPLE_PROMARK_MOPA_20W_COLOR: (t) => t.import_promark_mopa_20w_color,
  IMPORT_EXAMPLE_PROMARK_MOPA_60W_COLOR: (t) => t.import_promark_mopa_60w_color,
  IMPORT_EXAMPLE_PROMARK_MOPA_60W_COLOR_2: (t) => `${t.import_promark_mopa_60w_color} - 2`,
  IMPORT_EXAMPLE_PROMARK_MOPA_100W_COLOR: (t) => t.import_promark_mopa_100w_color,
  IMPORT_EXAMPLE_PROMARK_MOPA_100W_COLOR_2: (t) => `${t.import_promark_mopa_100w_color} - 2`,
  IMPORT_HELLO_BEAMBOX: (t) => t.import_hello_beambox,
  IMPORT_MATERIAL_TESTING_CUT: (t) => t.import_material_testing_cut,
  IMPORT_MATERIAL_TESTING_ENGRAVE: (t) => t.import_material_testing_engrave,
  IMPORT_MATERIAL_TESTING_LINE: (t) => t.import_material_testing_line,
  IMPORT_MATERIAL_TESTING_OLD: (t) => t.import_material_testing_old,
  IMPORT_MATERIAL_TESTING_PRINT: (t) => t.import_material_printing_test,
  IMPORT_MATERIAL_TESTING_SIMPLECUT: (t) => t.import_material_testing_simple_cut,
};

/** The menu label of an example, in the active language unless the menu strings are passed in. */
export const getExampleLabel = (key: ExampleFileKey, t: MenuLang = i18n.lang.topbar.menu): string =>
  exampleLabels[key](t);
