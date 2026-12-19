import alertCaller from '@core/app/actions/alert-caller';
import dialogCaller from '@core/app/actions/dialog-caller';
import progressCaller from '@core/app/actions/progress-caller';
import type { DxfDrawingSize, DxfUnitSelection } from '@core/app/components/dialogs/DxfUnitDialog';
import { inspectEndpoints } from '@core/app/components/dialogs/DxfUnitDialog/inspectEndpoints';
import { isMeasurable } from '@core/app/components/dialogs/DxfUnitDialog/utils';
import alertConstants from '@core/app/constants/alert-constants';
import NS from '@core/app/constants/namespaces';
import history from '@core/app/svgedit/history/history';
import HistoryCommandFactory from '@core/app/svgedit/history/HistoryCommandFactory';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import findDefs from '@core/app/svgedit/utils/findDef';
import workareaManager from '@core/app/svgedit/workarea';
import alertConfig from '@core/helpers/api/alert-config';
import { escapeHtml } from '@core/helpers/device-error-handler';
import i18n from '@core/helpers/i18n';
import changeLayersColor from '@core/helpers/layer/changeLayersColor';
import { isUnusedImportLayer, removeDefaultLayerIfEmpty } from '@core/helpers/layer/deleteLayer';
import { canImportIntoLayer } from '@core/helpers/layer/importLayer';
import { createLayer } from '@core/helpers/layer/layer-helper';
import requirejsHelper from '@core/helpers/requirejs-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import SymbolMaker from '@core/helpers/symbol-helper/symbolMaker';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import undoManager from '../../history/undoManager';
import { getBBox } from '../../utils/getBBox';
import { setHref } from '../../utils/href';

import { captureImportDestination } from './vectorImport/destination';
import type { DxfDrawing } from './vectorImport/dxfCenterlines';
import { withoutOutlyingCenterlines } from './vectorImport/dxfCenterlines';
import { readDxf } from './vectorImport/readDxf';

interface DxfOutput {
  bbox: DxfDrawingSize;
  excludedCounts?: Record<string, number>;
  geometry?: DxfDrawingSize;
  layerNames?: string[];
  outputLayers: Record<string, { paths: string[]; rgbCode: string }>;
  skippedCounts?: Record<string, number>;
  textCount?: number;
}

interface DxfConverter {
  parseString: (text: string) => DxfDrawing | null;
  toSVG: (parsed: DxfDrawing, scale: number, includeText?: boolean) => DxfOutput;
}

const describeCounts = (counts: Record<string, number> = {}) =>
  Object.keys(counts)
    .sort()
    .map((type) => [type, counts[type]].join(' × '))
    .join(', ');

const usableSize = (bbox?: DxfDrawingSize): bbox is DxfDrawingSize =>
  !!bbox && isMeasurable(bbox) && (bbox.width > 0 || bbox.height > 0);

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

/**
 * How an import ended: `cancelled` when the user closed the unit dialog, `failed` when the file
 * could not be read or holds nothing to import, `imported` when artwork was added.
 */
export type ImportDxfResult = 'cancelled' | 'failed' | 'imported';

const importDxf = async (
  source: Blob | string,
  {
    batch,
    parentCmd,
    silent = false,
  }: { batch?: { selection?: DxfUnitSelection }; parentCmd?: IBatchCommand; silent?: boolean } = {},
): Promise<ImportDxfResult> => {
  const {
    alert: tAlert,
    beambox: { popup: t },
  } = i18n.lang;
  const fail = (message: string): 'failed' => {
    alertCaller.popById('skip_dxf_version_warning');
    progressCaller.popById('loading_image');

    if (!silent) alertCaller.popUpError({ message });

    return 'failed';
  };
  const noArtwork = ({ excludedCounts, skippedCounts }: Pick<DxfOutput, 'excludedCounts' | 'skippedCounts'>) => {
    // Unknown entity names come from the file. Only the alerts render HTML.
    const excluded = escapeHtml(describeCounts(excludedCounts));
    const skipped = escapeHtml(describeCounts(skippedCounts));

    return fail(
      [t.import_dxf.empty, skipped && t.import_dxf.skipped, skipped, excluded && t.import_dxf.excluded, excluded]
        .filter(Boolean)
        .join('\n'),
    );
  };

  const { discardDetached, isCurrent } = captureImportDestination();
  const Dxf2Svg: DxfConverter = await requirejsHelper('dxf2svg');
  let parsed: DxfDrawing | null;
  let version: string | undefined;

  try {
    const drawing = await readDxf(source);

    if (!isCurrent()) return 'cancelled';

    version = drawing.version;
    parsed = Dxf2Svg.parseString(drawing.text);
  } catch (error) {
    console.error('Failed to read DXF:', error);

    return fail(t.import_dxf.parse_error);
  }

  if (!parsed) return fail(t.import_dxf.parse_error);

  if (!parsed.entities?.length) return fail(t.import_dxf.empty);

  progressCaller.popById('loading_image');

  if (!batch?.selection && version && version !== 'AC1027' && !alertConfig.read('skip_dxf_version_warning')) {
    alertCaller.popUp({
      checkbox: {
        callbacks: () => alertConfig.write('skip_dxf_version_warning', true),
        text: tAlert.dont_show_again,
      },
      id: 'skip_dxf_version_warning',
      message: t.dxf_version_waring,
      type: alertConstants.SHOW_POPUP_WARNING,
    });
  }

  const insunits = parsed.header?.insunits;
  const measure = (drawing: DxfDrawing) => {
    try {
      // Measure both bounds at unit scale so the dialog can switch without another conversion.
      const { bbox, excludedCounts, geometry, outputLayers, skippedCounts, textCount } = Dxf2Svg.toSVG(drawing, 1);

      return {
        bbox: { height: bbox.height, width: bbox.width },
        excludedCounts,
        geometry,
        hasArtwork: outputLayers && Object.keys(outputLayers).length > 0,
        skippedCounts,
        textCount,
      };
    } catch (error) {
      console.error('Failed to measure DXF:', error);

      return null;
    }
  };
  const drawing = measure(parsed);
  const excluded = describeCounts(drawing?.excludedCounts);

  if (drawing && !drawing.hasArtwork && (excluded || describeCounts(drawing.skippedCounts))) {
    return noArtwork(drawing);
  }

  const alternative = withoutOutlyingCenterlines(parsed);
  const reduced = alternative && measure(alternative);
  const reducedGeometry = reduced?.geometry ?? reduced?.bbox;
  const centerlines =
    alternative && (usableSize(reducedGeometry) || (reduced?.textCount && usableSize(reduced.bbox)))
      ? {
          bbox: usableSize(reducedGeometry) ? reducedGeometry : undefined,
          count: parsed.entities.length - alternative.entities.length,
        }
      : undefined;
  const text =
    drawing?.textCount && usableSize(drawing.bbox)
      ? { bbox: drawing.bbox, count: drawing.textCount, reduced: usableSize(reduced?.bbox) ? reduced.bbox : undefined }
      : undefined;
  const endpoints = inspectEndpoints(parsed);
  const selection =
    batch?.selection ??
    (await dialogCaller.showDxfDpiSelector({
      ...(parsed.entities.some((entity) => entity.type === 'LWPOLYLINE') ? { endpoints } : {}),
      bbox: text ? (usableSize(drawing?.geometry) ? drawing.geometry : null) : (drawing?.bbox ?? null),
      centerlines,
      excluded: excluded || undefined,
      insunits: insunits === undefined || insunits === null ? undefined : Number(insunits),
      text,
    }));

  if (!selection || !isCurrent()) {
    return 'cancelled';
  }

  if (batch) batch.selection = selection;

  progressCaller.openNonstopProgress({
    caption: t.loading_image,
    id: 'loading_image',
  });

  let converted: DxfOutput;

  try {
    // A geometry-only first file has no text choice to reuse. For a later
    // text-only sheet follow the standalone dialog's mandatory label setting.
    const includeText = selection.includeText ?? (!!text && !usableSize(drawing?.geometry));
    const canOmit = (includeText && text ? text.reduced : centerlines?.bbox) && centerlines;
    const chosen = selection.omitCenterlines && alternative && canOmit ? alternative : parsed;

    converted = Dxf2Svg.toSVG(chosen, selection.factor * 10, includeText);
  } catch (error) {
    console.error('Failed to convert DXF:', error);

    return fail(t.import_dxf.parse_error);
  }

  const { bbox, outputLayers, skippedCounts } = converted;
  const skipped = escapeHtml(describeCounts(skippedCounts));
  const layerNames = converted.layerNames ?? Object.keys(outputLayers);

  if (!layerNames.length) return noArtwork(converted);

  if (
    !Number.isFinite(bbox.width) ||
    !Number.isFinite(bbox.height) ||
    (bbox.width <= 0 && bbox.height <= 0) ||
    Object.values(outputLayers).some(
      ({ paths }) => !paths.length || paths.some((path) => /NaN|Infinity|undefined|d=""/.test(path.split('>', 1)[0])),
    )
  ) {
    return fail(t.import_dxf.parse_error);
  }

  if (skipped.length) {
    alertCaller.popUp({ message: [t.import_dxf.skipped, skipped].join('\n'), type: alertConstants.SHOW_POPUP_WARNING });
  }

  const { height, width } = workareaManager;

  if (!alertConfig.read('skip_dxf_oversize_warning') && (bbox.width > width || bbox.height > height)) {
    alertCaller.popUp({
      checkbox: {
        callbacks: () => {
          alertConfig.write('skip_dxf_oversize_warning', true);
        },
        text: tAlert.dont_show_again,
      },
      id: 'dxf_size_over_workarea',
      message: t.dxf_bounding_box_size_over,
      type: alertConstants.SHOW_POPUP_WARNING,
    });
  }

  selectionManager.clearSelection();

  const batchCmd = HistoryCommandFactory.createBatchCommand('Import DXF');
  // the layers that took the parts, by key, for the selection
  const importedLayers: string[] = [];
  const promises: Array<Promise<void>> = [];

  for (let i = 0; i < layerNames.length; i += 1) {
    const layerName = layerNames[i];
    const layer = outputLayers[layerName];
    // a DXF layer goes to the layer showing its name on the canvas being edited, or a new one
    const existingLayer = layerManager.getLayerByDisplayName(layerName);

    if (existingLayer && canImportIntoLayer(existingLayer.getGroup())) {
      const name = existingLayer.getName();

      if (layerName === i18n.lang.beambox.right_panel.layer_panel.layer1 && isUnusedImportLayer(existingLayer)) {
        batchCmd.addSubCommand(changeLayersColor([name], layer.rgbCode));
      }

      layerManager.setCurrentLayer(name);
      importedLayers.push(name);
    } else {
      const { name } = createLayer(layerName, {
        hexCode: layer.rgbCode,
        initConfig: true,
        parentCmd: batchCmd,
      });

      importedLayers.push(name);
    }

    const id = svgCanvas.getNextId();
    const symbol = document.createElementNS(NS.SVG, 'symbol') as unknown as SVGSymbolElement;

    symbol.setAttribute('overflow', 'visible');
    symbol.id = id;
    findDefs().appendChild(symbol);
    batchCmd.addSubCommand(new history.InsertElementCommand(symbol));
    symbol.innerHTML = layer.paths.join('');
    for (let j = symbol.childNodes.length - 1; j >= 0; j -= 1) {
      const child = symbol.childNodes[j] as unknown as SVGElement;

      if (child.tagName === 'path' && !$(child).attr('d')) {
        child.remove();
      } else {
        child.id = svgCanvas.getNextId();
        child.setAttribute('id', svgCanvas.getNextId());
      }
    }

    const useElem = document.createElementNS(NS.SVG, 'use');

    useElem.id = svgCanvas.getNextId();
    setHref(useElem, `#${symbol.id}`);
    layerManager.getCurrentLayer()!.appendChildren([useElem]);
    batchCmd.addSubCommand(new history.InsertElementCommand(useElem));

    const bb = getBBox(useElem, { ignoreTransform: true });

    const attrs: string[] = [];
    const keys = Object.keys(bb) as Array<keyof typeof bb>;

    for (let j = 0; j < keys.length; j += 1) {
      const key = keys[j];

      attrs.push(`${key}=${bb[key]}`);
    }

    const xform = attrs.join(' ');

    useElem.setAttribute('data-dxf', 'true');
    useElem.setAttribute('data-ratiofixed', 'true');
    useElem.setAttribute('data-xform', xform);

    const renderPreview = async () => {
      const imageSymbol = await SymbolMaker.makeImageSymbol(symbol, { parentCmd: batchCmd });

      if (imageSymbol && isCurrent()) {
        setHref(useElem, `#${imageSymbol.id}`);
        svgCanvas.updateElementColor(useElem);
      }
    };

    promises.push(renderPreview());
  }
  await Promise.all(promises);

  if (!isCurrent()) {
    discardDetached(batchCmd);

    return 'cancelled';
  }

  removeDefaultLayerIfEmpty({ parentCmd: batchCmd });
  layerManager.setSelectedLayers(importedLayers);

  if (parentCmd) parentCmd.addSubCommand(batchCmd);
  else undoManager.addCommandToHistory(batchCmd);

  return 'imported';
};

export default importDxf;
