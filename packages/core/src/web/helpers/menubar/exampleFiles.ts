import { match } from 'ts-pattern';

import alertCaller from '@core/app/actions/alert-caller';
import { adorModels, nxModels } from '@core/app/actions/beambox/constant';
import { initState } from '@core/app/components/beambox/RightPanel/ConfigPanel/initState';
import alertConstants from '@core/app/constants/alert-constants';
import { LaserType, promarkExampleParams } from '@core/app/constants/promark-constants';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import { importBvgString } from '@core/app/svgedit/operations/import/importBvg';
import beamFileHelper from '@core/helpers/beam-file-helper';
import { getPromarkInfo } from '@core/helpers/device/promark/promark-info';
import { toggleUnsavedChangedDialog } from '@core/helpers/file/export';
import { setFileInAnotherTab } from '@core/helpers/fileImportHelper';
import { checkIsAtEditor, isAtPage } from '@core/helpers/hashHelper';
import i18n from '@core/helpers/i18n';
import isWeb from '@core/helpers/is-web';
import { writeDataLayer } from '@core/helpers/layer/layer-config-helper';
import { getAllLayers } from '@core/helpers/layer/layer-helper';

import { checkBM24C } from '../checkFeature';

import { getExampleLabel } from './exampleLabels';

export { getExampleLabel };

export const exampleFileKeys = [
  // FOCUS PROBE
  'IMPORT_ACRYLIC_FOCUS_PROBE',
  'IMPORT_BEAMBOX_2_FOCUS_PROBE',
  // EXAMPLES for different workareas
  'IMPORT_EXAMPLE', // beamo
  'IMPORT_EXAMPLE_ADOR_LASER',
  'IMPORT_EXAMPLE_ADOR_PRINT_FULL',
  'IMPORT_EXAMPLE_ADOR_PRINT_SINGLE',
  'IMPORT_EXAMPLE_BEAMBOX_2',
  'EXAMPLE_FILE_BEAMO_2',
  'IMPORT_EXAMPLE_BEAMO_2_LASER',
  'IMPORT_EXAMPLE_BEAMO_2_PRINT',
  'IMPORT_EXAMPLE_BEAMO_2_PRINT_TEST',
  'IMPORT_EXAMPLE_HEXA',
  'IMPORT_EXAMPLE_HEXA_RF',
  'IMPORT_EXAMPLE_PROMARK',
  'IMPORT_EXAMPLE_PROMARK_ENGRAVING_1',
  'IMPORT_EXAMPLE_PROMARK_ENGRAVING_2',
  'IMPORT_HELLO_BEAMBOX',
] as const;

export const materialTestFileKeys = [
  'IMPORT_MATERIAL_TESTING_CUT',
  'IMPORT_MATERIAL_TESTING_ENGRAVE',
  'IMPORT_MATERIAL_TESTING_LINE',
  'IMPORT_MATERIAL_TESTING_OLD',
  'IMPORT_MATERIAL_TESTING_PRINT',
  'IMPORT_MATERIAL_TESTING_SIMPLECUT',
] as const;

export const promarkColorTestFileKeys = [
  'IMPORT_EXAMPLE_PROMARK_MOPA_20W_COLOR',
  'IMPORT_EXAMPLE_PROMARK_MOPA_60W_COLOR',
  'IMPORT_EXAMPLE_PROMARK_MOPA_60W_COLOR_2',
  'IMPORT_EXAMPLE_PROMARK_MOPA_100W_COLOR',
  'IMPORT_EXAMPLE_PROMARK_MOPA_100W_COLOR_2',
] as const;

export type ExampleFileKey =
  | (typeof exampleFileKeys)[number]
  | (typeof materialTestFileKeys)[number]
  | (typeof promarkColorTestFileKeys)[number];
type ExampleFileMap = Partial<Record<ExampleFileKey, string>>;

const exampleCache: Partial<Record<WorkAreaModel, ExampleFileMap>> = {};

// Note:
// 1. add bvg files to s3 (web) and public/examples (desktop) when adding new example files
// 2. use an empty string to always show the menu item in desktop but prevent to import the file
// 3. hanlde example files of limited models in getExamples
const basicExamples: ExampleFileMap = {
  EXAMPLE_FILE_BEAMO_2: '',
  IMPORT_ACRYLIC_FOCUS_PROBE: 'examples/focus_probe.bvg',
  IMPORT_BEAMBOX_2_FOCUS_PROBE: 'examples/beambox_2_focus_probe.bvg',
  IMPORT_EXAMPLE: 'examples/badge.bvg',
  IMPORT_EXAMPLE_ADOR_LASER: 'examples/ador_example_laser.bvg',
  IMPORT_EXAMPLE_ADOR_PRINT_FULL: '',
  IMPORT_EXAMPLE_ADOR_PRINT_SINGLE: '',
  IMPORT_EXAMPLE_BEAMBOX_2: 'examples/beambox_2_example.bvg',
  IMPORT_EXAMPLE_BEAMO_2_LASER: 'examples/beamo_2_example_laser.bvg',
  IMPORT_EXAMPLE_BEAMO_2_PRINT: '',
  IMPORT_EXAMPLE_BEAMO_2_PRINT_TEST: '',
  IMPORT_EXAMPLE_HEXA: 'examples/hexa_example.bvg',
  IMPORT_EXAMPLE_HEXA_RF: 'examples/hexa_rf_example.bvg',
  IMPORT_EXAMPLE_PROMARK: 'examples/promark_example.bvg',
  IMPORT_EXAMPLE_PROMARK_ENGRAVING_1: '',
  IMPORT_EXAMPLE_PROMARK_ENGRAVING_2: '',
  IMPORT_HELLO_BEAMBOX: 'examples/hello-beambox.bvg',
  IMPORT_MATERIAL_TESTING_PRINT: '',
};

const getStaticExamples = (workarea: WorkAreaModel): ExampleFileMap => {
  if (exampleCache[workarea]) {
    return exampleCache[workarea];
  }

  let examples: ExampleFileMap = basicExamples;

  if (adorModels.has(workarea)) {
    examples = {
      ...basicExamples,
      IMPORT_EXAMPLE_ADOR_PRINT_FULL: 'examples/ador_example_printing_full.bvg',
      IMPORT_EXAMPLE_ADOR_PRINT_SINGLE: 'examples/ador_example_printing_single.bvg',
      IMPORT_MATERIAL_TESTING_CUT: 'examples/ador_cutting_test.bvg',
      IMPORT_MATERIAL_TESTING_ENGRAVE: 'examples/ador_engraving_test.bvg',
      IMPORT_MATERIAL_TESTING_OLD: 'examples/ador_engraving_test_classic.bvg',
      IMPORT_MATERIAL_TESTING_PRINT: 'examples/ador_color_ring.bvg',
      IMPORT_MATERIAL_TESTING_SIMPLECUT: 'examples/ador_cutting_test_simple.bvg',
    };
  } else if (nxModels.has(workarea)) {
    examples = {
      ...basicExamples,
      IMPORT_MATERIAL_TESTING_CUT: 'examples/mat_test_cut_beambox_2.bvg',
      IMPORT_MATERIAL_TESTING_ENGRAVE: 'examples/mat_test_engrave_beambox_2.bvg',
      IMPORT_MATERIAL_TESTING_LINE: 'examples/mat_test_line.bvg',
    };

    if (workarea === 'fbm2') {
      examples = {
        ...examples,
        EXAMPLE_FILE_BEAMO_2: '',
        IMPORT_EXAMPLE_BEAMO_2_LASER: 'examples/beamo_2_example_laser.bvg',
        IMPORT_EXAMPLE_BEAMO_2_PRINT: 'examples/beamo_2_example_printing_full.bvg',
        IMPORT_EXAMPLE_BEAMO_2_PRINT_TEST: 'examples/beamo_2_printing_test.beam',
        IMPORT_MATERIAL_TESTING_PRINT: checkBM24C() ? 'examples/beamo_2_color_ring.bvg' : '',
      };
    }
  } else if (workarea === 'fpm1') {
    examples = {
      ...basicExamples,
      IMPORT_EXAMPLE_PROMARK_ENGRAVING_1: 'examples/promark_engraving_example_1.beam',
      IMPORT_EXAMPLE_PROMARK_ENGRAVING_2: 'examples/promark_engraving_example_2.beam',
      IMPORT_EXAMPLE_PROMARK_MOPA_20W_COLOR: 'examples/promark_mopa_20w_color_example.bvg',
      IMPORT_EXAMPLE_PROMARK_MOPA_60W_COLOR: 'examples/promark_mopa_60w_color_example.bvg',
      IMPORT_EXAMPLE_PROMARK_MOPA_60W_COLOR_2: 'examples/promark_mopa_60w_color_example_2.bvg',
      IMPORT_EXAMPLE_PROMARK_MOPA_100W_COLOR: 'examples/promark_mopa_100w_color_example.bvg',
      IMPORT_EXAMPLE_PROMARK_MOPA_100W_COLOR_2: 'examples/promark_mopa_100w_color_example_2.bvg',
    };
  } else {
    examples = {
      ...basicExamples,
      IMPORT_MATERIAL_TESTING_CUT: 'examples/mat_test_cut.bvg',
      IMPORT_MATERIAL_TESTING_ENGRAVE: 'examples/mat_test_engrave.bvg',
      IMPORT_MATERIAL_TESTING_LINE: 'examples/mat_test_line.bvg',
      IMPORT_MATERIAL_TESTING_OLD: 'examples/mat_test_old.bvg',
      IMPORT_MATERIAL_TESTING_SIMPLECUT: 'examples/mat_test_simple_cut.bvg',
    };
  }

  exampleCache[workarea] = examples;

  return examples;
};

// MOPA color examples require a MOPA laser source; blank paths keep the menu items visible
// but make loadExampleFile show the unsupported_example_file alert.
const mopaColorUnsupportedOverrides: ExampleFileMap = {
  IMPORT_EXAMPLE_PROMARK_MOPA_20W_COLOR: '',
  IMPORT_EXAMPLE_PROMARK_MOPA_60W_COLOR: '',
  IMPORT_EXAMPLE_PROMARK_MOPA_60W_COLOR_2: '',
  IMPORT_EXAMPLE_PROMARK_MOPA_100W_COLOR: '',
  IMPORT_EXAMPLE_PROMARK_MOPA_100W_COLOR_2: '',
};

export const getExamples = (workarea: WorkAreaModel): ExampleFileMap => {
  const examples = getStaticExamples(workarea);

  // getPromarkInfo depends on the currently selected device, so it must stay outside exampleCache.
  if (workarea === 'fpm1' && getPromarkInfo().laserType !== LaserType.MOPA) {
    return { ...examples, ...mopaColorUnsupportedOverrides };
  }

  return examples;
};

/**
 * The example the welcome page offers as a starting point for a machine model: a laser design the
 * model can run. null when there is none worth offering (Promark UV, Promark on web, models without
 * a laser example) or the example has no file for this model.
 */
export const getStarterExampleKey = (model: undefined | WorkAreaModel): ExampleFileKey | null => {
  if (!model) return null;

  const key = match<WorkAreaModel, ExampleFileKey | null>(model)
    .with('fbm1', () => 'IMPORT_EXAMPLE')
    .with('fbb1b', 'fbb1p', () => 'IMPORT_HELLO_BEAMBOX')
    .with('fbb2', () => 'IMPORT_EXAMPLE_BEAMBOX_2')
    .with('fbm2', () => 'IMPORT_EXAMPLE_BEAMO_2_LASER')
    .with('fhexa1', () => 'IMPORT_EXAMPLE_HEXA')
    .with('fhx2rf', () => 'IMPORT_EXAMPLE_HEXA_RF')
    .with('ado1', () => 'IMPORT_EXAMPLE_ADOR_LASER')
    .with('fpm1', () =>
      !isWeb() && [LaserType.Desktop, LaserType.MOPA].includes(getPromarkInfo().laserType)
        ? 'IMPORT_EXAMPLE_PROMARK'
        : null,
    )
    .with('flv1', 'fuv1', () => null)
    .exhaustive();

  return key && getExamples(model)[key] ? key : null;
};

export const getExampleVisibility = (
  workarea: WorkAreaModel,
): { disabledKeys: ExampleFileKey[]; enabledKeys: ExampleFileKey[] } => {
  const examples = { ...getExamples(workarea) };

  if (!checkBM24C()) {
    delete examples.IMPORT_EXAMPLE_BEAMO_2_PRINT;
    delete examples.IMPORT_EXAMPLE_BEAMO_2_PRINT_TEST;
  }

  const enabledKeys = Object.keys(examples) as ExampleFileKey[];
  const disabledKeys: ExampleFileKey[] = exampleFileKeys.filter((key) => !enabledKeys.includes(key));

  if (workarea !== 'fpm1') {
    materialTestFileKeys.forEach((key) => {
      if (!enabledKeys.includes(key)) disabledKeys.push(key);
    });
  }

  return {
    disabledKeys,
    enabledKeys,
  };
};

export const getExampleFileName = (key: ExampleFileKey): string | undefined => {
  const workarea = useDocumentStore.getState().workarea;

  return getExamples(workarea)[key];
};

// Promark engraving examples ship with a single layer; their parameters are tuned per laser
// source (Desktop / MOPA) and watt on import so the file matches the currently selected machine.
const promarkEngravingExampleKeys: ExampleFileKey[] = [
  'IMPORT_EXAMPLE_PROMARK_ENGRAVING_1',
  'IMPORT_EXAMPLE_PROMARK_ENGRAVING_2',
];

const applyPromarkExampleParams = () => {
  const { laserType, watt } = getPromarkInfo();
  const params = promarkExampleParams[laserType]?.[watt];

  if (!params) return;

  getAllLayers().forEach((layer) => {
    writeDataLayer(layer, 'power', params.power);
    writeDataLayer(layer, 'speed', params.speed);
    writeDataLayer(layer, 'frequency', params.frequency);

    if (params.pulseWidth !== undefined) {
      writeDataLayer(layer, 'pulseWidth', params.pulseWidth);
    }
  });

  // Sync the config panel store with the freshly written layer attributes.
  initState();
};

const downloadExampleFile = (key: ExampleFileKey, path: string): void => {
  const oReq = new XMLHttpRequest();

  // Retry downloads the same file again; the unsaved-changes question was already answered
  const handleFailure = () => {
    alertCaller.popUp({
      buttonType: alertConstants.RETRY_CANCEL,
      message: i18n.lang.message.example_download_failed,
      onRetry: () => downloadExampleFile(key, path),
    });
  };

  oReq.open('GET', isWeb() ? `https://beam-studio-web.s3.ap-northeast-1.amazonaws.com/${path}` : path, true);
  oReq.responseType = 'blob';
  oReq.onerror = handleFailure;

  oReq.onload = async function onload() {
    // Bundled examples load over file://, which reports status 0 on success
    if (oReq.status !== 0 && (oReq.status < 200 || oReq.status >= 300)) {
      handleFailure();

      return;
    }

    const resp = oReq.response;

    if (path.endsWith('.beam')) {
      // .beam is a binary scene bundle (used for examples that embed raster images).
      await beamFileHelper.readBeam(new File([resp], path.split('/').pop()!));
    } else {
      const buf = Buffer.from(await new Response(resp).arrayBuffer());
      let string = buf.toString();

      if (i18n.getActiveLang() !== 'en') {
        const LANG = i18n.lang.beambox.right_panel.layer_panel;

        string = string.replace(/Engraving/g, LANG.layer_engraving).replace(/Cutting/g, LANG.layer_cutting);
      }

      await importBvgString(string);
    }

    if (promarkEngravingExampleKeys.includes(key)) {
      applyPromarkExampleParams();
    }

    // A loaded example is a new document: drop the previous file's path, cloud link and name,
    // and name it after the menu item the user picked
    currentFileManager.clear();
    currentFileManager.setFileName(getExampleLabel(key));
    // A freshly opened example has nothing to save yet
    currentFileManager.setHasUnsavedChanges(false);
  };

  oReq.send();
};

export const loadExampleFile = async (key: ExampleFileKey) => {
  if (isAtPage('welcome')) {
    setFileInAnotherTab({ key, type: 'example' });

    return;
  }

  if (!checkIsAtEditor()) return;

  const path = getExampleFileName(key);

  if (!path) {
    alertCaller.popUp({ message: i18n.lang.message.unsupported_example_file });

    return;
  }

  const res = await toggleUnsavedChangedDialog();

  if (!res) {
    return;
  }

  downloadExampleFile(key, path);
};
