import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import { dpmm } from '@core/app/actions/beambox/constant';
import canvasEvents from '@core/app/actions/canvas/canvasEvents';
import progressCaller from '@core/app/actions/progress-caller';
import { openMultiFileImport } from '@core/app/components/dialogs/MultiFileImport/open';
import { canAddCanvas, prepareCanvasChange, withCanvasLocked } from '@core/app/svgedit/canvases/canvasManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import workareaManager from '@core/app/svgedit/workarea';
import { pauseCapture } from '@core/helpers/browserCopies/signals';
import { escapeHtml } from '@core/helpers/device-error-handler';
import i18n from '@core/helpers/i18n';
import { ProgressTypes } from '@core/interfaces/IProgress';

import { getImportFileType } from '../getImportFileType';
import { captureImportDestination } from '../vectorImport/destination';

import { type ArtworkType, type BatchChoices, readArtwork } from './artwork';
import { readBeamDesigns } from './beam';
import { type Design, installDesigns } from './install';
import { createPreviewSession } from './preview';
import type { MultiFileOptions } from './types';

interface Input {
  file: File;
  index: number;
  type: 'beam' | ArtworkType;
}

const progress = 'loading_image';

const runImport = async (inputs: Input[]): Promise<boolean> => {
  const messages = i18n.lang.multi_file_import;
  const separateOnly = inputs.some(({ type }) => type === 'ai' || type === 'pdf' || type === 'dxf');
  const beamCount = inputs.filter(({ type }) => type === 'beam').length;
  const height = workareaManager.maxY / dpmm;
  const width = workareaManager.width / dpmm;
  const { isCurrent } = captureImportDestination();
  const selectedLayers = layerManager.getSelectedLayers();
  const activeLayer = layerManager.getCurrentLayerName();
  const selected = [...selectionManager.getSelectedElements(true)];
  const resume = pauseCapture();
  const urls = new Set<string>();
  const sources: Design[][] = [];
  const choices: BatchChoices = {};
  let current = inputs[0].file;
  let completed = false;

  try {
    prepareCanvasChange();

    // Ask the first actual SVG for the module and layer choices, even when a PDF was picked first.
    // Results are stored at their original indices for naming, ordering and separate canvases.
    const firstSvg = inputs.find((item) => item.type === 'svg');
    const firstDxf = inputs.find((item) => item.type === 'dxf');
    const order = [...new Set([firstSvg, firstDxf, ...inputs])].filter((item): item is Input => !!item);

    for (const [position, { file, index, type }] of order.entries()) {
      current = file;

      const status = {
        caption: sprintf(messages.progress, position + 1, inputs.length),
        id: progress,
        percentage: Math.round((100 * position) / inputs.length),
        revealOnEsc: false,
        // A preceding vector converter can leave its indeterminate loader open under this ID.
        type: ProgressTypes.STEPPING,
      };

      if (progressCaller.checkIdExist(progress)) progressCaller.update(progress, status);
      else await progressCaller.openSteppingProgress(status);

      if (!isCurrent()) return false;

      if (type === 'beam') {
        const designs = await readBeamDesigns(file);

        if (!designs.length) throw new Error('No designs');

        sources[index] = designs.map((source) => ({ beam: true, file, source }));
      } else {
        const source = await readArtwork(file, type, choices);

        if (!source) return false;

        sources[index] = [{ beam: false, file, source }];
        // Remember originals before installation moves them out of the source layers.
        for (const layer of source.layers) {
          for (const image of layer.querySelectorAll('image[origImage]')) {
            const url = image.getAttribute('origImage');

            if (url?.startsWith('blob:')) urls.add(url);
          }
        }
      }

      if (!isCurrent()) return false;
    }

    const designs = sources.flat();
    const { buildPreview, getPlan } = createPreviewSession(designs, separateOnly, isCurrent);
    let options: MultiFileOptions | null;

    progressCaller.popById(progress);

    if (inputs.length === 1) {
      // File > Import also accepts a single BEAM as artwork, without a merge dialog.
      options = { gapX: 0, gapY: 0, height, mergeBy: 'name', mode: 'separate', nesting: false, width };
      await buildPreview(options, () => undefined, new AbortController().signal);
    } else {
      options = await openMultiFileImport({
        beamCount,
        buildPreview,
        files: inputs.map(({ file }) => file),
        height,
        separateOnly,
        width,
      });
    }

    if (!options || !isCurrent()) return false;

    // Only the successfully previewed settings can be committed. No second conversion or search.
    const plan = getPlan(options);

    if (!plan) return false;

    resume();
    installDesigns(designs, plan.geometry, plan.pages, plan.options);
    completed = true;
    canvasEvents.addImage();

    return true;
  } catch (error) {
    console.error('Failed to import designs', error);

    if (isCurrent()) {
      alertCaller.popUpError({ message: sprintf(messages.failed, escapeHtml(current.name)) });
    }

    return false;
  } finally {
    progressCaller.popById(progress);
    resume();

    if (!completed) {
      urls.forEach((url) => URL.revokeObjectURL(url));

      if (isCurrent()) {
        layerManager.setSelectedLayers(selectedLayers, activeLayer);

        if (selected.length && selected.every((element) => element.isConnected)) selectionManager.multiSelect(selected);
      }
    }
  }
};

export const importMultipleFiles = async (files: File[]): Promise<boolean> => {
  if (!files.length) return false;

  const inputs: Input[] = [];

  for (const [index, file] of files.entries()) {
    const type = getImportFileType(file);

    if (type !== 'ai' && type !== 'beam' && type !== 'bitmap' && type !== 'dxf' && type !== 'pdf' && type !== 'svg') {
      alertCaller.popUpError({ message: i18n.lang.beambox.svg_editor.unnsupported_file_type });

      return false;
    }

    inputs.push({ file, index, type });
  }

  if (!canAddCanvas()) {
    alertCaller.popUpError({ message: i18n.lang.multi_file_import.unavailable });

    return false;
  }

  return withCanvasLocked(() => runImport(inputs));
};
