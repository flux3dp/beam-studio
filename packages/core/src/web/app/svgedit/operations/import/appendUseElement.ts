import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { laserModules, printingModules } from '@core/app/constants/layer-module/layer-modules';
import { layerColorPalette } from '@core/app/constants/layerColorPalette';
import NS from '@core/app/constants/namespaces';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import history from '@core/app/svgedit/history/history';
import type { Layer } from '@core/app/svgedit/layer/layer';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import normalizeLayerColor from '@core/helpers/color/normalizeLayerColor';
import rgbToHex from '@core/helpers/color/rgbToHex';
import i18n from '@core/helpers/i18n';
import { canImportIntoLayer, hasInitialLayerSettings } from '@core/helpers/layer/importLayer';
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
  if (!layer || !canImportIntoLayer(layer)) return false;

  const currentModule = getData(layer, 'module') as LayerModuleType;
  const isCurrentPrinting = printingModules.has(currentModule);
  const isTargetPrinting = printingModules.has(targetModule);

  if (isCurrentPrinting !== isTargetPrinting) return false;

  return true;
};

// The divider emits RGB percentages. Never treat the legacy black fallback for a paint
// server (e.g. a gradient) as evidence that it belongs on a renamed black layer.
const normalizePaint = (paint: null | string): null | string => {
  const value = paint?.trim() ?? '';

  if (/^rgb\(\s*[\d.]+%\s*,\s*[\d.]+%\s*,\s*[\d.]+%\s*\)$/i.test(value)) return rgbToHex(value);

  return normalizeLayerColor(value);
};

// A fresh canvas starts with an empty grey layer. Give that paint its own palette settings,
// but keep a layer the user has already configured or drawn on.
const isPlaceholder = (layer: Layer, hex: string): boolean => {
  if (hex !== layerColorPalette[0].hex || layer.getDisplayName() !== i18n.lang.beambox.right_panel.layer_panel.layer1) {
    return false;
  }

  const group = layer.getGroup();

  return !group.querySelector(':scope > :not(title):not(filter)') && hasInitialLayerSettings(group);
};

// A layer's paint survives a rename. Its old hex name can also survive a change of paint.
const findColorLayer = (hex: string, targetModule: LayerModuleType, importedName?: string) => {
  const matches = (layer: Layer): boolean => {
    if (normalizePaint(layer.getColor()) !== hex || layer.getFullColor()) return false;

    const group = layer.getGroup();

    return canImportIntoLayer(group) && getData(group, 'module') === targetModule && !isPlaceholder(layer, hex);
  };
  const assigned = importedName && layerManager.getLayerByName(importedName);

  if (assigned && matches(assigned)) return assigned;

  const named = layerManager.getLayerByDisplayName(hex);

  if (named && matches(named)) return named;

  const current = layerManager.getCurrentLayer();

  if (current && matches(current)) return current;

  return layerManager.getAllLayers().findLast(matches);
};

// An empty name denotes loose artwork in the import-local destination map.
// A named source layer may have the same label as the active layer.
const ungrouped = '';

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
    const laserColor = type === 'color' && laserModules.has(targetModule) ? normalizePaint(color) : null;

    if (type === 'image-trace') {
      targetLayerName = 'Traced Path';
    } else if (type === 'color') {
      targetLayerName = laserColor ?? rgbToHex(color!);
    }

    const requestedLayerName = targetLayerName;
    const importedLayerName = layerNames?.get(requestedLayerName);
    let targetLayer: Layer | null | undefined;

    if (laserColor) {
      targetLayer = findColorLayer(laserColor, targetModule, importedLayerName);

      if (targetLayer) layerNames?.set(requestedLayerName, targetLayer.getName());
    } else {
      targetLayer = importedLayerName
        ? layerManager.getLayerByName(importedLayerName)
        : layerManager.getLayerByDisplayName(requestedLayerName);
      targetLayerName = importedLayerName ? toDisplayLayerName(importedLayerName) : requestedLayerName;

      if (type === 'layer' && targetLayer && targetLayer.getName() === layerNames?.get(ungrouped)) {
        targetLayer = null;
      }
    }

    if (!targetLayer || (!laserColor && !checkLayerModule(targetLayer.getGroup(), targetModule))) {
      const { layer: newLayer, name: newLayerName } = createLayer(targetLayerName, {
        initConfig: true,
        parentCmd: batchCmd,
      });

      layerNames?.set(requestedLayerName, newLayerName);

      const { maxSpeed, minSpeed } = getWorkarea(useDocumentStore.getState().workarea);

      if (type === 'layer' && targetLayerName) {
        // A number sign can also be part of the source name, e.g. Plate#12#P35S30.
        const matchPara = targetLayerName.match(/#([SP]-?(?:\d|\.\d)[-SP0-9.]*\b)/i);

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
        if (laserColor && getData(newLayer, 'module') !== targetModule) {
          writeDataLayer(newLayer, 'module', targetModule);
        }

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
    } else if (layerManager.getCurrentLayer() !== targetLayer) {
      layerManager.setCurrentLayer(targetLayer.getName());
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

    if (type === 'layer' && layerNames) {
      const destination = layerManager.getCurrentLayerName();

      if (destination) layerNames.set(ungrouped, destination);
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
     * Requested layer name → the layer (its logical name) this import chose for it: every later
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
