import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { printingModules } from '@core/app/constants/layer-module/layer-modules';
import NS from '@core/app/constants/namespaces';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import history from '@core/app/svgedit/history/history';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import normalizeLayerColor from '@core/helpers/color/normalizeLayerColor';
import rgbToHex from '@core/helpers/color/rgbToHex';
import i18n from '@core/helpers/i18n';
import { getData, writeDataLayer } from '@core/helpers/layer/layer-config-helper';
import { createLayer } from '@core/helpers/layer/layer-helper';
import { getDefaultModule } from '@core/helpers/layer-module/layer-module-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import storage from '@core/implementations/storage';
import type { IBatchCommand, ICommand } from '@core/interfaces/IHistory';
import type { ImportType } from '@core/interfaces/ImportSvg';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

const checkLayerModule = (layer: Element, targetModule: LayerModuleType): boolean => {
  if (!layer) return false;

  const currentModule = getData(layer, 'module') as LayerModuleType;
  const isCurrentPrinting = printingModules.has(currentModule);
  const isTargetPrinting = printingModules.has(targetModule);

  if (isCurrentPrinting !== isTargetPrinting) return false;

  return true;
};

export function selectImportLayer(
  batchCmd: IBatchCommand,
  color: null | string,
  {
    layerName,
    layerNames,
    targetModule,
    type,
  }: {
    layerName?: string;
    layerNames?: Map<string, string>;
    targetModule: LayerModuleType;
    type: ImportType;
  },
) {
  // switch currentLayer, and create layer if necessary
  let targetLayerName = layerName!;

  if ((type === 'layer' && layerName) || (type === 'color' && color) || type === 'image-trace') {
    if (type === 'image-trace') {
      targetLayerName = 'Traced Path';
    } else if (type === 'color') {
      targetLayerName = rgbToHex(color!);
    }

    const requestedLayerName = targetLayerName;
    const importedLayerName = layerNames?.get(requestedLayerName);
    // otherwise a layer showing the requested name on the canvas being edited takes the part
    const targetLayer = importedLayerName
      ? layerManager.getLayerElementByName(importedLayerName)
      : (layerManager.getLayerByDisplayName(requestedLayerName)?.getGroup() ?? null);

    targetLayerName = importedLayerName ? toDisplayLayerName(importedLayerName) : requestedLayerName;

    if (!targetLayer || !checkLayerModule(targetLayer, targetModule)) {
      const { layer: newLayer, name: newLayerName } = createLayer(targetLayerName, {
        initConfig: true,
        parentCmd: batchCmd,
      });

      layerNames?.set(requestedLayerName, newLayerName);

      const { maxSpeed, minSpeed } = getWorkarea(useDocumentStore.getState().workarea);

      if (type === 'layer' && targetLayerName) {
        const matchPara = targetLayerName.match(/#([-SP0-9.]*\b)/i);

        if (matchPara) {
          const matchPower = matchPara[1].match(/P([-0-9.]*)/i);
          const matchSpeed = matchPara[1].match(/S([-0-9.]*)/i);
          let parsePower = matchPower ? Number.parseFloat(matchPower[1]) : Number.NaN;
          let parseSpeed = matchSpeed ? Number.parseFloat(matchSpeed[1]) : Number.NaN;

          if (!Number.isNaN(parsePower)) {
            parsePower = Math.round(parsePower * 10) / 10;
            parsePower = Math.max(Math.min(parsePower, 100), 0);
            writeDataLayer(newLayer, 'power', parsePower);
          }

          if (!Number.isNaN(parseSpeed)) {
            parseSpeed = Math.round(parseSpeed * 10) / 10;
            parseSpeed = Math.max(Math.min(parseSpeed, maxSpeed), minSpeed);
            writeDataLayer(newLayer, 'speed', parseSpeed);
          }
        }
      } else if (type === 'color') {
        // The dialog reads the saved rows. The legacy index can be absent or point to a different color.
        const rows = storage.get('layer-color-config')?.array;
        const config =
          Array.isArray(rows) && // Prefer the key that already worked if an old palette also contains a conflicting shorthand.
          (rows.find((row) => typeof row?.color === 'string' && row.color.toUpperCase() === requestedLayerName) ??
            rows.find((row) => normalizeLayerColor(row?.color) === requestedLayerName));

        if (config && [config.power, config.speed, config.repeat].every(Number.isFinite)) {
          writeDataLayer(newLayer, 'power', Math.max(Math.min(config.power, 100), 0));
          writeDataLayer(newLayer, 'speed', Math.max(Math.min(config.speed, maxSpeed), minSpeed));
          writeDataLayer(newLayer, 'repeat', config.repeat);
        }
      }

      if (printingModules.has(targetModule)) {
        // TODO: make sure if the targetModule is always suitable for workarea
        writeDataLayer(newLayer, 'module', targetModule);
        writeDataLayer(newLayer, 'fullcolor', true);
      }
    } else if (layerManager.getCurrentLayerElement() !== targetLayer) {
      layerManager.setCurrentLayer(targetLayer.querySelector('title')?.textContent ?? '');
    }
  } else {
    let targetLayer = layerManager.getCurrentLayerElement();

    if (!targetLayer || !checkLayerModule(targetLayer, targetModule)) {
      const { layer, name: newLayerName } = createLayer(
        printingModules.has(targetModule) ? i18n.lang.layer_module.printing : i18n.lang.layer_module.general_laser,
        { initConfig: true, parentCmd: batchCmd },
      );

      targetLayer = layer;

      layerManager.setCurrentLayer(newLayerName);
    }

    if (printingModules.has(targetModule)) {
      // TODO: make sure if the targetModule is always suitable for workarea
      writeDataLayer(targetLayer!, 'module', targetModule);
      writeDataLayer(targetLayer!, 'fullcolor', true);
    }
  }
}

const appendUseElement = (
  symbol: null | SVGSymbolElement,
  args: {
    hidden?: boolean;
    layerName?: string;
    /**
     * Requested layer name → the layer (its logical name) this import created for it: every later
     * part of the same import follows it there, even when the name was numbered to stay unique.
     */
    layerNames?: Map<string, string>;
    targetModule?: LayerModuleType;
    type: ImportType;
  },
): null | {
  command: ICommand;
  element: SVGUseElement;
} => {
  // create a use element
  if (!symbol) {
    return null;
  }

  const batchCmd = new history.BatchCommand('Append Use Element');
  const { hidden = false, layerName, layerNames, targetModule = getDefaultModule(), type } = args;
  const useEl = document.createElementNS(NS.SVG, 'use');

  useEl.id = svgCanvas.getNextId();
  useEl.setAttributeNS(NS.XLINK, 'xlink:href', `#${symbol.id}`);

  if (hidden) {
    useEl.style.visibility = 'hidden';
  }

  selectImportLayer(batchCmd, symbol.getAttribute('data-color'), { layerName, layerNames, targetModule, type });

  layerManager.getCurrentLayer()!.appendChildren([useEl]);

  useEl.setAttribute('data-svg', 'true');
  useEl.setAttribute('data-ratiofixed', 'true');

  if (type === 'nolayer' && !printingModules.has(targetModule)) {
    useEl.setAttribute('data-wireframe', 'true');

    const iterationStack = [symbol] as Element[];

    while (iterationStack.length > 0) {
      const node = iterationStack.pop();

      if (node?.nodeType === 1 && node.tagName !== 'STYLE') {
        if (!['g', 'tspan'].includes(node.tagName)) {
          node.setAttribute('data-wireframe', 'true');
          node.setAttribute('stroke', '#000');
          node.setAttribute('fill-opacity', '0');
          node.setAttribute('fill', 'none');
        }

        iterationStack.push(...(Array.from(node.childNodes) as Element[]));
      }
    }
  }

  batchCmd.addSubCommand(new history.InsertElementCommand(useEl));

  return { command: batchCmd, element: useEl as SVGUseElement };
};

export default appendUseElement;
