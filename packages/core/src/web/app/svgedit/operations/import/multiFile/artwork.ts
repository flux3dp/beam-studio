import alertCaller from '@core/app/actions/alert-caller';
import type { DxfUnitSelection } from '@core/app/components/dialogs/DxfUnitDialog';
import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { printingModules } from '@core/app/constants/layer-module/layer-modules';
import { layerColorPalette } from '@core/app/constants/layerColorPalette';
import { getCanvasRecords, writeCanvasRecords } from '@core/app/svgedit/canvases/canvasManager';
import { generateCanvasId } from '@core/app/svgedit/canvases/registry';
import { BatchCommand } from '@core/app/svgedit/history/history';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import findDefs from '@core/app/svgedit/utils/findDef';
import workareaManager from '@core/app/svgedit/workarea';
import i18n from '@core/helpers/i18n';
import { writeDataLayer } from '@core/helpers/layer/layer-config-helper';
import { createLayer } from '@core/helpers/layer/layer-helper';
import { isSvgPreprocessingEnabled } from '@core/helpers/svgPreprocessingPreference';
import webNeedConnectionWrapper from '@core/helpers/web-need-connection-helper';
import { pdfHelper } from '@core/implementations/pdfHelper';
import type { ImportType } from '@core/interfaces/ImportSvg';

import importDxf from '../importDxf';
import importSvg from '../importSvg';
import readBitmapFile from '../readBitmapFile';
import { captureImportDestination } from '../vectorImport/destination';

import type { BeamDesign } from './beam';

export type ArtworkType = 'ai' | 'bitmap' | 'dxf' | 'pdf' | 'svg';

export interface BatchChoices {
  selection?: DxfUnitSelection;
  svg?: { importType: ImportType; targetModule: LayerModuleType };
}

const importArtwork = async (file: File, type: ArtworkType, choices: BatchChoices, parentCmd: BatchCommand) => {
  const { isCurrent } = captureImportDestination();
  const { layer } = createLayer(i18n.lang.beambox.right_panel.layer_panel.layer1, {
    hexCode: layerColorPalette[0].hex,
    initConfig: true,
    parentCmd,
  });

  if (type === 'dxf') return (await importDxf(file, { batch: choices, parentCmd })) === 'imported';

  if (type === 'bitmap') {
    const module = choices.svg?.targetModule;
    const print = module && printingModules.has(module);

    if (print) {
      writeDataLayer(layer, 'module', module);
      writeDataLayer(layer, 'fullcolor', true);
    }

    const image = await readBitmapFile(file, {
      fit: { height: workareaManager.maxY, width: workareaManager.width },
      gray: !print,
      parentCmd,
      waitForImage: true,
    });

    return !!image;
  }

  const load = async (source: Blob) => {
    const elements = await importSvg(source, {
      ...choices.svg,
      onOptions: (options) => {
        choices.svg = options;
      },
      parentCmd,
      skipByLayer: type !== 'svg',
      waitForImage: true,
    });

    return Boolean(elements?.length);
  };

  if (type === 'svg') return isSvgPreprocessingEnabled() ? load(file) : webNeedConnectionWrapper(() => load(file));

  const { blob, errorMessage } = await pdfHelper.pdfToSvgBlob(file);

  if (!isCurrent()) return false;

  if (!blob) {
    alertCaller.popUpError({ message: errorMessage || i18n.lang.beambox.popup.pdf2svg.error_when_converting_pdf });

    return false;
  }

  return load(Object.assign(blob, { name: file.name }));
};

// The existing converters need an active canvas for text metrics, layer selection and <use> references.
// Give them an isolated canvas. Detach its layers and definitions together, retaining handlers and image
// URLs. None of the temporary commands enter history, even when the user cancels a format dialog.
export const readArtwork = async (file: File, type: ArtworkType, choices: BatchChoices): Promise<BeamDesign | null> => {
  const previous = layerManager.getActiveCanvasId();
  const records = getCanvasRecords();
  const id = generateCanvasId(records.map((canvas) => canvas.id));
  const registry = new BatchCommand('Stage import');
  const defs = findDefs();
  const existing = new Set(defs.children);

  writeCanvasRecords([...records, { id, name: file.name }], registry);
  layerManager.resync(id, { repairEmptyCanvases: false });

  const { discardDetached, isCurrent } = captureImportDestination();
  const changes = new BatchCommand('Read artwork');

  try {
    if (!(await importArtwork(file, type, choices, changes)) || !isCurrent()) return null;

    selectionManager.clearSelection();

    const layers = layerManager.getAllLayers().map((layer) => layer.getGroup());
    const definitions = Array.from(defs.children).filter((node) => !existing.has(node)) as SVGElement[];

    return { defs: definitions, layers, name: file.name };
  } finally {
    if (isCurrent()) {
      selectionManager.clearSelection();
      layerManager.getAllLayers().forEach((layer) => layer.getGroup().remove());
      Array.from(defs.children).forEach((node) => {
        if (!existing.has(node)) node.remove();
      });
      registry.unapply();
      layerManager.resync(previous);
    } else {
      discardDetached(changes);
      discardDetached(registry);
    }
  }
};
