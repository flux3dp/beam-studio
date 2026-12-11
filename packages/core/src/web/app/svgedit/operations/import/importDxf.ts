import alertCaller from '@core/app/actions/alert-caller';
import dialogCaller from '@core/app/actions/dialog-caller';
import progressCaller from '@core/app/actions/progress-caller';
import type { DxfDrawingSize } from '@core/app/components/dialogs/DxfUnitDialog';
import alertConstants from '@core/app/constants/alert-constants';
import NS from '@core/app/constants/namespaces';
import history from '@core/app/svgedit/history/history';
import HistoryCommandFactory from '@core/app/svgedit/history/HistoryCommandFactory';
import layerManager from '@core/app/svgedit/layer/layerManager';
import findDefs from '@core/app/svgedit/utils/findDef';
import workareaManager from '@core/app/svgedit/workarea';
import alertConfig from '@core/helpers/api/alert-config';
import i18n from '@core/helpers/i18n';
import { removeDefaultLayerIfEmpty } from '@core/helpers/layer/deleteLayer';
import { createLayer } from '@core/helpers/layer/layer-helper';
import requirejsHelper from '@core/helpers/requirejs-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import SymbolMaker from '@core/helpers/symbol-helper/symbolMaker';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import undoManager from '../../history/undoManager';
import { getBBox } from '../../utils/getBBox';
import { setHref } from '../../utils/href';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

/**
 * How an import ended: `cancelled` when the user closed the unit dialog, `failed` when the file
 * could not be read or holds nothing to import, `imported` when artwork was added.
 */
export type ImportDxfResult = 'cancelled' | 'failed' | 'imported';

const importDxf = async (file: Blob, { silent = false }: { silent?: boolean } = {}): Promise<ImportDxfResult> => {
  const {
    alert: tAlert,
    beambox: { popup: t },
  } = i18n.lang;
  const Dxf2Svg = await requirejsHelper('dxf2svg');
  const parsed = await new Promise<any>((resolve) => {
    const reader = new FileReader();

    reader.onloadend = (evt) => {
      if (!alertConfig.read('skip_dxf_version_warning')) {
        const autoCadVersionMatch = (evt.target?.result as string).match(/AC\d+/);

        if (autoCadVersionMatch) {
          const autoCadVersion = autoCadVersionMatch[0].substring(2, autoCadVersionMatch[0].length);

          if (autoCadVersion !== '1027') {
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
        }
      }

      let parsed: any = null;

      try {
        parsed = Dxf2Svg.parseString(evt.target?.result);
      } catch (error) {
        // a broken file must end in the parse error, not leave the import waiting forever
        console.error('Failed to parse DXF:', error);
      }

      resolve(parsed);
    };
    reader.readAsText(file);
  });

  progressCaller.popById('loading_image');

  if (!parsed) {
    alertCaller.popById('skip_dxf_version_warning');

    if (!silent) {
      alertCaller.popUpError({ message: t.import_dxf.parse_error });
    }

    return 'failed';
  }

  if (!parsed.entities || !parsed.entities.length) {
    alertCaller.popById('skip_dxf_version_warning');

    if (!silent) {
      alertCaller.popUpError({ message: t.import_dxf.empty });
    }

    return 'failed';
  }

  const insunits = parsed.header?.insunits;
  let drawingSize: DxfDrawingSize | null = null;

  try {
    // measured once at one canvas unit per drawing unit, so the dialog can preview any scale
    const { bbox } = Dxf2Svg.toSVG(parsed, 1);

    drawingSize = { height: bbox.height, width: bbox.width };
  } catch (error) {
    console.error('Failed to measure DXF:', error);
  }

  // millimetres per drawing unit
  const unitLength = await dialogCaller.showDxfDpiSelector({
    bbox: drawingSize,
    insunits: insunits === undefined || insunits === null ? undefined : Number(insunits),
  });

  if (!unitLength) {
    return 'cancelled';
  }

  progressCaller.openNonstopProgress({
    caption: t.loading_image,
    id: 'loading_image',
  });

  const { bbox, outputLayers } = Dxf2Svg.toSVG(parsed, unitLength * 10);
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

  const batchCmd = HistoryCommandFactory.createBatchCommand('Import DXF');
  const layerNames = Object.keys(outputLayers);
  // the layers that took the parts, by key, for the selection
  const importedLayers: string[] = [];
  const promises = [];

  for (let i = 0; i < layerNames.length; i += 1) {
    const layerName = layerNames[i];
    const layer = outputLayers[layerName];
    // a DXF layer goes to the layer showing its name on the canvas being edited, or a new one
    const existingLayer = layerManager.getLayerByDisplayName(layerName);

    if (existingLayer) {
      layerManager.setCurrentLayer(existingLayer.getName());
      importedLayers.push(existingLayer.getName());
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

    const attrs = [];
    const keys = Object.keys(bb) as Array<keyof typeof bb>;

    for (let j = 0; j < keys.length; j += 1) {
      const key = keys[j];

      attrs.push(`${key}=${bb[key]}`);
    }

    const xform = attrs.join(' ');

    useElem.setAttribute('data-dxf', 'true');
    useElem.setAttribute('data-ratiofixed', 'true');
    useElem.setAttribute('data-xform', xform);

    promises.push(
      // eslint-disable-next-line no-async-promise-executor
      new Promise<void>(async (resolve) => {
        const imageSymbol = await SymbolMaker.makeImageSymbol(symbol);

        if (imageSymbol) {
          setHref(useElem, `#${imageSymbol.id}`);
          svgCanvas.updateElementColor(useElem);
        }

        resolve();
      }),
    );
  }
  await Promise.all(promises);

  removeDefaultLayerIfEmpty({ parentCmd: batchCmd });
  layerManager.setSelectedLayers(importedLayers);
  undoManager.addCommandToHistory(batchCmd);

  return 'imported';
};

export default importDxf;
