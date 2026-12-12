import alertCaller from '@core/app/actions/alert-caller';
import alertConstants from '@core/app/constants/alert-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import changeWorkarea from '@core/app/svgedit/operations/changeWorkarea';
import { importBvgString } from '@core/app/svgedit/operations/import/importBvg';
import beamFileHelper from '@core/helpers/beam-file-helper';
import { toggleUnsavedChangedDialog } from '@core/helpers/file/export';
import { checkIsAtEditor } from '@core/helpers/hashHelper';
import i18n from '@core/helpers/i18n';
import { loadExampleFile } from '@core/helpers/menubar/exampleFiles';

import { gunzip, isGzip, readBundledAsset, sha256Hex } from './assets';
import { resolveLaunchRequest } from './catalog';
import { loadAssembly } from './loadAssembly';
import { getTemplateTitle } from './text';
import type { AuthoredTemplate, TemplateLaunchRequest, TemplateVariant } from './types';

const showOpenFailed = (onRetry?: () => void) =>
  alertCaller.popUp({
    buttonType: onRetry ? alertConstants.RETRY_CANCEL : undefined,
    message: i18n.lang.project_templates.open_failed,
    onRetry,
    type: alertConstants.SHOW_POPUP_ERROR,
  });

/**
 * Reads, checks and imports one listed variant. The bytes must be the ones the catalog records (and
 * QA signed off, for an approved variant); anything else leaves the document as it was.
 */
const readAuthoredVariant = async (item: AuthoredTemplate, variant: TemplateVariant): Promise<void> => {
  let data: ArrayBuffer;

  try {
    data = await readBundledAsset(variant.scene);
  } catch (error) {
    console.error('Failed to read the project template', variant.scene, error);
    showOpenFailed(() => readAuthoredVariant(item, variant));

    return;
  }

  // A `.bvg.gz` scene is inflated first: its checksum covers the scene as imported, so it still holds
  // when a server sent the file with Content-Encoding: gzip and the browser inflated it already
  let scene = data;

  if (variant.scene.endsWith('.gz') && isGzip(data)) {
    try {
      scene = await gunzip(data);
    } catch (error) {
      console.error('Failed to inflate the project template', variant.scene, error);
      showOpenFailed();

      return;
    }
  }

  if ((await sha256Hex(scene)) !== variant.checksum) {
    console.error('Project template does not match its checksum', variant.scene);
    showOpenFailed();

    return;
  }

  if (useDocumentStore.getState().workarea !== variant.workarea) changeWorkarea(variant.workarea);

  if (variant.scene.endsWith('.beam')) {
    await beamFileHelper.readBeam(new File([scene], variant.scene.split('/').pop()!));
  } else {
    let drawing = Buffer.from(scene).toString();

    try {
      const { withAssembly } = await loadAssembly();

      drawing = withAssembly(drawing, item.id, variant.checksum, getTemplateTitle(item));
    } catch (error) {
      console.warn('Template assembly unavailable', error);
    }

    await importBvgString(drawing);
  }

  // a fresh, named local copy: no path, no cloud file, nothing to save until it is edited
  currentFileManager.clear();
  currentFileManager.setFileName(getTemplateTitle(item));
  currentFileManager.setHasUnsavedChanges(false);
};

/**
 * Opens a catalog request in this editor: the receiving end of the Welcome page, a new desktop
 * tab or a new browser tab. The request is resolved against this tab's own catalog again, so an
 * unknown, retired or no longer eligible item fails closed with a message instead of opening.
 */
export const openTemplateInCurrentTab = async (request: null | TemplateLaunchRequest): Promise<void> => {
  const entry = resolveLaunchRequest(request);

  if (!entry) {
    showOpenFailed();

    return;
  }

  if (entry.kind === 'machine-example') {
    await loadExampleFile(entry.exampleKey, { workarea: entry.workarea });

    return;
  }

  if (!checkIsAtEditor()) return;

  if (!(await toggleUnsavedChangedDialog())) return;

  await readAuthoredVariant(entry.item, entry.variant);
};
