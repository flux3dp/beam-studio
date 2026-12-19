import type { ReactNode } from 'react';

import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import { modelsWithModules } from '@core/app/actions/beambox/constant';
import presprayArea from '@core/app/actions/canvas/prespray-area';
import progressCaller from '@core/app/actions/progress-caller';
import alertConstants from '@core/app/constants/alert-constants';
import { type LayerModuleType, printingModules } from '@core/app/constants/layer-module/layer-modules';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { DashDensityError } from '@core/app/svgedit/dashes/geometry';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { moveElements } from '@core/app/svgedit/operations/move';
import selectionManager from '@core/app/svgedit/selection';
import { getBBox } from '@core/app/svgedit/utils/getBBox';
import alertConfig from '@core/helpers/api/alert-config';
import i18n from '@core/helpers/i18n';
import { removeDefaultLayerIfEmpty } from '@core/helpers/layer/deleteLayer';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type { ILang } from '@core/interfaces/ILang';
import type { ImportType } from '@core/interfaces/ImportSvg';

import { prepareAffinityLayers } from '../vectorImport/affinityLayers';
import { captureImportDestination } from '../vectorImport/destination';
import { prepareLayerTransforms } from '../vectorImport/layerTransforms';
import { prepareSvg } from '../vectorImport/prepareSvg';

import type { SvgSource } from './utils/detectSvgSource';
import { detectSvgSource } from './utils/detectSvgSource';
import { determineImportType } from './utils/determineImportType';
import { determineTargetModule } from './utils/determineTargetModule';
import { handleBitmapImport } from './utils/handleBitmapImport';
import { processOutputData } from './utils/processOutputData';
import { uploadAndDivideSvg } from './utils/uploadAndDivideSvg';

const MAX_SVG_FILE_SIZE_BYTES = 3 * 1024 * 1024; // 3MB
const PREVIEW_BYTE_LIMIT = 100 * 1024 * 1024;
// Keep the file preview for dense maps, but skip additional DOM copies and style passes.
const PREVIEW_NODE_LIMIT = 25_000;
const PREVIEW_PATH_COMMAND_LIMIT = 1_000_000;

const ELEMENT_COUNT_THRESHOLD = 1_000; // 1000 elements
const PATH_D_COMMAND_COUNT_THRESHOLD = 50_000; // 50,000 commands

const callTooLargeAlert = (id: string, message: ReactNode) =>
  new Promise<boolean>((resolve) => {
    if (alertConfig.read('skip-svg-import-warning')) {
      resolve(true); // If the user has opted out of the alert, resolve immediately

      return;
    }

    alertCaller.popUp({
      alwaysTriggerCheckboxCallbacks: false,
      buttonType: alertConstants.CONFIRM_CANCEL,
      caption: i18n.lang.beambox.popup.import_svg.title,
      checkbox: {
        callbacks: () => {
          console.log('User opted out of large SVG import alert');
          alertConfig.write('skip-svg-import-warning', true);
        },
        text: i18n.lang.alert.dont_show_again,
      },
      id,
      message,
      messageIcon: 'notice',
      onCancel: () => resolve(false),
      onConfirm: () => resolve(true),
      reverse: true,
    });
  });

function getTotalElementCount(doc: Document): number {
  return doc.querySelectorAll('path, rect, circle, ellipse, line, polyline, polygon').length;
}

// Helper to check path 'd' attribute complexity
function getPathDComplexity(
  doc: Document,
  pathCommandThreshold: number,
): { isTooManyCommands: boolean; totalCommands: number } {
  const pathElements = doc.querySelectorAll('path');
  let totalCommands = 0;
  let isTooManyCommands = false;

  for (const pathEl of pathElements) {
    const dAttribute = pathEl.getAttribute('d');

    if (dAttribute) {
      const commands = dAttribute.match(/[MLHVCSQTAZ]/gi); // Matches all SVG path command letters, case-insensitive

      totalCommands += commands?.length ?? 0;

      if (totalCommands > pathCommandThreshold) isTooManyCommands = true;
    }
  }

  return { isTooManyCommands, totalCommands };
}

export async function performSvgPreChecks(
  file: Blob,
  lang: ILang, // _lang is still passed, but not used directly in this revised snippet's messages
  sizeThresholdMaxBytes: number = MAX_SVG_FILE_SIZE_BYTES,
  elementCountThreshold: number = ELEMENT_COUNT_THRESHOLD,
  pathDCommandCountThreshold: number = PATH_D_COMMAND_COUNT_THRESHOLD,
): Promise<{
  byLayer?: string;
  elementCount?: number;
  normalized?: string;
  preview?: Blob | Document;
  proceed: boolean;
  source?: SvgSource;
  totalPathDCommands?: number;
}> {
  const {
    beambox: {
      popup: { import_svg: t },
    },
  } = lang;
  const warningMessages = Array.of<Record<'content' | 'id', string>>();

  try {
    // 1. Quick Check: File Size
    if (file.size > sizeThresholdMaxBytes) {
      const currentSizeMB = (file.size / 1024 / 1024).toFixed(2);
      const maxSizeMB = (sizeThresholdMaxBytes / 1024 / 1024).toFixed(2);

      warningMessages.push({
        content: sprintf(t.file_size_warning, currentSizeMB, maxSizeMB),
        id: 'file_size_warning',
      });
    }

    // 2. Validate the document before showing import options or handing it to the divider.
    let prepared: Awaited<ReturnType<typeof prepareSvg>>;

    try {
      prepared = await prepareSvg(file);
    } catch (error) {
      console.warn('SVG parsing error detected.', error);
      alertCaller.popUpError({ id: 'svg-parse-error', message: t.parse_error });

      return { proceed: false };
    }

    const { doc, normalized } = prepared;

    // 3. Total Element Count Check
    const elementCount = getTotalElementCount(doc);

    if (elementCount > elementCountThreshold) {
      warningMessages.push({
        content: sprintf(t.element_count_warning, elementCount, elementCountThreshold),
        id: 'element_count_warning',
      });
    }

    // 4. Path 'd' Command Count Check
    const { isTooManyCommands, totalCommands } = getPathDComplexity(doc, pathDCommandCountThreshold);

    const totalPathDCommands = totalCommands;

    if (isTooManyCommands) {
      warningMessages.push({
        content: sprintf(t.path_d_command_count_warning, totalCommands, pathDCommandCountThreshold),
        id: 'path_d_command_count_warning',
      });
    }

    // 5. Show combined alert if any warnings were generated
    if (warningMessages.length > 0) {
      const combinedMessage = (
        <>
          <div>{t.intro_message}</div>
          {warningMessages.map(({ content, id }) => (
            <div key={id}>{content}</div>
          ))}
          <div>{t.advice_message}</div>
          <div>{t.advice_message_2}</div>
          <div>{t.confirmation_message}</div>
        </>
      );
      const continueImport = await callTooLargeAlert('too_large_svg', combinedMessage);

      if (!continueImport) {
        return { elementCount, proceed: false, totalPathDCommands };
      }
    }

    // Only the by-layer upload uses the mutable DOM. Other modes keep the original normalization.
    const source = detectSvgSource(doc);
    const affinity = (!source || source === 'affinity') && prepareAffinityLayers(doc, source === 'affinity');
    const byLayer =
      prepareLayerTransforms(doc) ??
      (affinity ? new XMLSerializer().serializeToString(doc.documentElement) : undefined);

    let preview: Blob | Document | undefined;

    if (file.size < PREVIEW_BYTE_LIMIT) {
      const dense =
        totalPathDCommands > PREVIEW_PATH_COMMAND_LIMIT || doc.getElementsByTagName('*').length > PREVIEW_NODE_LIMIT;

      preview = dense ? new Blob([normalized ?? file], { type: 'image/svg+xml' }) : doc;
    }

    return {
      byLayer,
      elementCount,
      normalized,
      preview,
      proceed: true,
      source,
      totalPathDCommands,
    };
  } catch (error) {
    // Catch any unexpected errors during the process
    console.error('Unexpected error in performSvgPreChecks:', error);

    return { proceed: false };
  }
}
function finalizeImport(
  elements: SVGElement[],
  isFromNounProject: boolean,
  batchCmd: IBatchCommand,
  parentCmd: IBatchCommand | undefined,
): void {
  removeDefaultLayerIfEmpty({ parentCmd: batchCmd });
  presprayArea.togglePresprayArea();
  progressCaller.popById('loading_image');

  if (isFromNounProject) {
    elements.forEach((elem) => elem.setAttribute('data-np', '1'));
  }

  layerManager.setSelectedLayers([layerManager.getCurrentLayerName()!]);

  let minX = Infinity;
  let minY = Infinity;

  elements.forEach((elem) => {
    const { x, y } = getBBox(elem);

    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
  });

  if (elements.length > 0) {
    // This is a shared origin shift, not an independent drag of each label.
    // Translate a new local guide just like its painted source. Keeping the same
    // translation on the wrapper as well would apply it twice on the next sync.
    const targets = elements.map((elem) =>
      elem.hasAttribute('data-textpath-g') && !elem.hasAttribute('transform')
        ? (elem.querySelector<SVGPathElement>(':scope > path[data-text-guide]') ?? elem)
        : elem,
    );

    moveElements(Array(targets.length).fill(-minX), Array(targets.length).fill(-minY), targets, false, true);
    selectionManager.multiSelect(elements);
  }

  if (!batchCmd.isEmpty()) {
    if (parentCmd) parentCmd.addSubCommand(batchCmd);
    else undoManager.addCommandToHistory(batchCmd);
  }
}

const importSvg = async (
  blob: Blob,
  {
    importType,
    isFromNounProject,
    onOptions,
    parentCmd,
    skipByLayer = false,
    targetModule = null,
    waitForImage = false,
  }: Partial<{
    importType?: ImportType;
    isFromNounProject?: boolean;
    onOptions?: (options: { importType: ImportType; targetModule: LayerModuleType }) => void;
    parentCmd?: IBatchCommand;
    skipByLayer: boolean;
    targetModule: LayerModuleType | null;
    waitForImage: boolean;
  }> = {},
): Promise<SVGElement[] | undefined> => {
  const { lang } = i18n;
  const { discardDetached, isCurrent } = captureImportDestination();
  const preCheckResult = await performSvgPreChecks(blob, lang);

  if (!preCheckResult.proceed || !isCurrent()) {
    return; // Stop import based on pre-check results
  }

  const hasModule = modelsWithModules.has(useDocumentStore.getState().workarea);

  targetModule = await determineTargetModule(targetModule, hasModule, lang);

  if (!targetModule || !isCurrent()) return;

  importType = await determineImportType(
    importType,
    targetModule,
    skipByLayer,
    lang,
    preCheckResult.source,
    preCheckResult.preview,
  );

  if (!importType || !isCurrent()) return;

  onOptions?.({ importType, targetModule });

  // This function is the heavy part of the import process,
  // mainly on the division of the SVG into elements
  const source =
    importType === 'layer' ? (preCheckResult.byLayer ?? preCheckResult.normalized) : preCheckResult.normalized;
  const wireframe = importType === 'nolayer' && !printingModules.has(targetModule);
  const outputData = await uploadAndDivideSvg(blob, importType, lang, source, true, wireframe);

  if (!outputData || !isCurrent()) return;

  // Keep staged parts private until the bitmap, if present, has decoded successfully.
  const batchCmd = new history.BatchCommand('Import SVG');
  const currentLayer = layerManager.getCurrentLayerName();
  const selectedLayers = layerManager.getSelectedLayers();
  const elementOptions = { parentCmd: batchCmd, targetModule, type: importType };
  let processedElements: SVGElement[];

  try {
    processedElements = await processOutputData(outputData, blob, elementOptions, importType);

    if (!isCurrent()) return;

    const bitmap = await handleBitmapImport(
      outputData,
      targetModule,
      batchCmd,
      processedElements.length > 0,
      lang,
      waitForImage,
    );

    if (!isCurrent()) return;

    if (bitmap) processedElements.push(bitmap);
  } catch (error) {
    if (!isCurrent()) return;

    if (!batchCmd.isEmpty()) {
      batchCmd.unapply();
      layerManager.resync();
      layerManager.setSelectedLayers(selectedLayers, currentLayer);
    }

    progressCaller.popById('loading_image');
    console.error('Failed to import divided SVG:', error);
    alertCaller.popUpError({
      message:
        error instanceof DashDensityError
          ? lang.beambox.right_panel.object_panel.option_panel.dash.dense
          : lang.beambox.popup.failed_to_load_svg,
    });

    return;
  } finally {
    discardDetached(batchCmd);
  }

  if (!processedElements.length) {
    progressCaller.popById('loading_image');
    alertCaller.popUpError({ message: lang.beambox.popup.failed_to_load_svg });

    return;
  }

  finalizeImport(processedElements, Boolean(isFromNounProject), batchCmd, parentCmd);

  return processedElements;
};

export default importSvg;
