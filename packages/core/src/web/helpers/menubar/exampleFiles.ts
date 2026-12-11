import { match } from 'ts-pattern';

import alertCaller from '@core/app/actions/alert-caller';
import { initState } from '@core/app/components/beambox/RightPanel/ConfigPanel/initState';
import alertConstants from '@core/app/constants/alert-constants';
import { LaserType, promarkExampleParams } from '@core/app/constants/promark-constants';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import changeWorkarea from '@core/app/svgedit/operations/changeWorkarea';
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

import { getExampleLabel } from './exampleLabels';
import type { ExampleFileKey } from './exampleList';
import { getExamples } from './exampleList';

export { getExampleLabel };

export type { ExampleFileKey } from './exampleList';
export {
  exampleFileKeys,
  getExamples,
  getExampleVisibility,
  materialTestFileKeys,
  promarkColorTestFileKeys,
} from './exampleList';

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

/**
 * Where an example's bytes are read from: bundled with the desktop app (served over file://),
 * downloaded from FLUX's bucket on web
 */
export const getExampleFileUrl = (path: string): string =>
  isWeb() ? `https://beam-studio-web.s3.ap-northeast-1.amazonaws.com/${path}` : path;

const downloadExampleFile = (key: ExampleFileKey, path: string, workarea?: WorkAreaModel): void => {
  const oReq = new XMLHttpRequest();

  // Retry downloads the same file again; the unsaved-changes question was already answered
  const handleFailure = () => {
    alertCaller.popUp({
      buttonType: alertConstants.RETRY_CANCEL,
      message: i18n.lang.message.example_download_failed,
      onRetry: () => downloadExampleFile(key, path, workarea),
    });
  };

  oReq.open('GET', getExampleFileUrl(path), true);
  oReq.responseType = 'blob';
  oReq.onerror = handleFailure;

  oReq.onload = async function onload() {
    // Bundled examples load over file://, which reports status 0 on success
    if (oReq.status !== 0 && (oReq.status < 200 || oReq.status >= 300)) {
      handleFailure();

      return;
    }

    const resp = oReq.response;

    // Opened for another model (project templates): the document takes that work area once the
    // bytes are here, so a failed download leaves it as it was
    if (workarea && useDocumentStore.getState().workarea !== workarea) changeWorkarea(workarea);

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

/**
 * `workarea` opens the example for that model instead of the document's (the project template
 * catalog lets the user browse other models); without it the document's work area decides.
 */
export const loadExampleFile = async (key: ExampleFileKey, { workarea }: { workarea?: WorkAreaModel } = {}) => {
  if (isAtPage('welcome')) {
    setFileInAnotherTab({ key, type: 'example' });

    return;
  }

  if (!checkIsAtEditor()) return;

  const path = workarea ? getExamples(workarea)[key] : getExampleFileName(key);

  if (!path) {
    alertCaller.popUp({ message: i18n.lang.message.unsupported_example_file });

    return;
  }

  const res = await toggleUnsavedChangedDialog();

  if (!res) {
    return;
  }

  downloadExampleFile(key, path, workarea);
};
