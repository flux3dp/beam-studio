import progressCaller from '@core/app/actions/progress-caller';
import { CanvasElements } from '@core/app/constants/canvasElements';
import { colorMap, PrintingColors } from '@core/app/constants/color-constants';
import { LayerModule, printingModules } from '@core/app/constants/layer-module/layer-modules';
import NS from '@core/app/constants/namespaces';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import selectionManager from '@core/app/svgedit/selection';
import updateLayerColor from '@core/helpers/color/updateLayerColor';
import updateImageDisplay from '@core/helpers/image/updateImageDisplay';
import isDev from '@core/helpers/is-dev';
import { deleteLayerByName } from '@core/helpers/layer/deleteLayer';
import { getData, getLayerDpmm, writeDataLayer } from '@core/helpers/layer/layer-config-helper';
import { cloneLayer } from '@core/helpers/layer/layer-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import symbolMaker from '@core/helpers/symbol-helper/symbolMaker';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import layerToImage from '../layerToImage';

import splitColor from './splitColor';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

const PROGRESS_ID = 'split-full-color';

// A split can remove the last placement of a bitmap, which also removes its definition.
// Replay all the commands in reverse so restoring a layer restores its pixels too.
const startSplit = () => {
  const cmd = new history.BatchCommand('Split Full Color Layer');
  const urls: string[] = [];
  const current = layerManager.getCurrentLayerName();
  const selected = [...layerManager.getSelectedLayers()];
  let reverted = false;

  const revert = () => {
    if (reverted) return;

    reverted = true;
    cmd.unapply();
    urls.forEach((url) => URL.revokeObjectURL(url));
    layerManager.identifyLayers();
    layerManager.setSelectedLayers(selected, current ?? undefined);
  };

  return { cmd, revert, urls };
};

const splitLayer = async (layerName: string, operation: ReturnType<typeof startSplit>, showProgress = true) => {
  const layer = layerManager.getLayerElementByName(layerName)!;
  const fullColor = getData(layer, 'fullcolor');
  const ref = getData(layer, 'ref');
  const layerModule = getData(layer, 'module');
  const split = getData(layer, 'split');

  if (
    !layerModule ||
    !printingModules.has(layerModule) ||
    !fullColor ||
    ref ||
    split ||
    layerModule === LayerModule.UV_PRINT
  ) {
    return null;
  }

  selectionManager.clearSelection();

  if (showProgress) {
    progressCaller.openNonstopProgress({
      id: PROGRESS_ID,
      message: 'Splitting Full Color Layer',
      timeout: 120000,
    });
  }

  try {
    return await createSplitLayers(layer, layerName, layerModule === LayerModule.PRINTER_4C, operation);
  } finally {
    if (showProgress) progressCaller.popById(PROGRESS_ID);
  }
};

const createSplitLayers = async (
  layer: SVGGElement,
  layerName: string,
  is4c: boolean,
  { cmd: batchCmd, urls }: ReturnType<typeof startSplit>,
) => {
  const blendKWithCmy = getData(layer, 'blendKWithCmy');
  const uses = [...layer.querySelectorAll('use')];
  let raster: Awaited<ReturnType<typeof layerToImage>>;

  try {
    uses.forEach((use) => symbolMaker.switchImageSymbol(use, false));
    raster = await layerToImage(layer, { blendKWithCmy, dpmm: getLayerDpmm(layer), isFullColor: true });
  } finally {
    uses.forEach((use) => symbolMaker.switchImageSymbol(use, true));
  }

  const { bbox, cmykBlob, rgbBlob } = raster;

  if (!rgbBlob || bbox.width === 0 || bbox.height === 0) return null;

  const whiteInkSaturation = getData(layer, 'wInk')!;
  const includeWhite = isDev() && whiteInkSaturation > 0;
  const colorData = await splitColor(rgbBlob, cmykBlob, { blendKWithCmy, includeWhite });

  const createImage = (blob: Blob) => {
    const imgUrl = URL.createObjectURL(blob);
    const image = document.createElementNS(NS.SVG, 'image') as unknown as SVGImageElement;

    urls.push(imgUrl);
    image.setAttribute('x', bbox.x.toString());
    image.setAttribute('y', bbox.y.toString());
    image.setAttribute('width', bbox.width.toString());
    image.setAttribute('height', bbox.height.toString());
    image.setAttribute('id', svgCanvas.getNextId());
    image.setAttribute('style', 'pointer-events:inherit');
    image.setAttribute('preserveAspectRatio', 'none');
    image.setAttribute('origImage', imgUrl);
    image.setAttribute('data-threshold', '254');
    image.setAttribute('data-shading', 'true');
    image.setAttribute('data-ratiofixed', 'true');
    image.removeAttribute('data-fullcolor');

    return image;
  };

  const newLayers: SVGGElement[] = [];
  const promises: Array<Promise<void>> = [];
  // the split layers are named after what the layer shows ("Print (C)"), not its key ("Print@@c-…")
  const displayName = toDisplayLayerName(layerName);
  // cloneLayer appends at the top and records that position; record the move so redo lands here too
  const placeAboveOriginal = (newLayer: Element) => {
    const { nextSibling, parentNode } = newLayer;

    layer.parentNode!.insertBefore(newLayer, layer.nextSibling);
    batchCmd.addSubCommand(new history.MoveElementCommand(newLayer, nextSibling, parentNode!));
  };

  if (is4c) {
    const cloneRes = cloneLayer(layerName, {
      configOnly: true,
      isSub: true,
      name: `${displayName} (4C)`,
      parentCmd: batchCmd,
    });

    if (cloneRes) {
      const { elem: newLayer } = cloneRes;

      writeDataLayer(newLayer, 'split', true);

      const CMYK_FIXED_RATIO = 0.9; // compensation for 4C printing, to avoid over saturation

      const cRatio = getData(layer, 'cRatio');

      if (cRatio) writeDataLayer(newLayer, 'cRatio', cRatio * CMYK_FIXED_RATIO);

      const mRatio = getData(layer, 'mRatio');

      if (mRatio) writeDataLayer(newLayer, 'mRatio', mRatio * CMYK_FIXED_RATIO);

      const yRatio = getData(layer, 'yRatio');

      if (yRatio) writeDataLayer(newLayer, 'yRatio', yRatio * CMYK_FIXED_RATIO);

      const kRatio = getData(layer, 'kRatio');

      if (kRatio) writeDataLayer(newLayer, 'kRatio', kRatio * CMYK_FIXED_RATIO);

      for (const { color, data } of colorData) {
        if (!data || color === PrintingColors.WHITE) continue;

        const newImage = createImage(data);

        newLayer.appendChild(newImage);

        const c = colorMap[color];
        const promise = updateImageDisplay(newImage, { rejectOnError: true });

        newImage.setAttribute('data-color', c);
        promises.push(promise);
      }

      placeAboveOriginal(newLayer);
      newLayers.push(newLayer);
    }
  } else {
    // split to 4 / 5 layers
    const cRatio = getData(layer, 'cRatio');
    const mRatio = getData(layer, 'mRatio');
    const yRatio = getData(layer, 'yRatio');
    const kRatio = getData(layer, 'kRatio');
    const params = [null, { strength: kRatio }, { strength: cRatio }, { strength: mRatio }, { strength: yRatio }];

    for (let i = 0; i < colorData.length; i++) {
      const { color, data } = colorData[i];

      if (color === PrintingColors.WHITE && !includeWhite) continue;

      const nameSuffix = colorMap[color].toUpperCase();
      const res = cloneLayer(layerName, {
        configOnly: true,
        isSub: true,
        name: `${displayName} (${nameSuffix})`,
        parentCmd: batchCmd,
      });

      if (!res) continue;

      const { elem: newLayer } = res;

      writeDataLayer(newLayer, 'color', color);
      writeDataLayer(newLayer, 'fullcolor', false);
      writeDataLayer(newLayer, 'split', true);

      if (color === PrintingColors.WHITE) {
        const whiteSpeed = getData(layer, 'wSpeed');
        const whiteMultipass = getData(layer, 'wMultipass');
        const whiteRepeat = getData(layer, 'wRepeat');

        writeDataLayer(newLayer, 'ink', whiteInkSaturation);
        writeDataLayer(newLayer, 'printingSpeed', whiteSpeed);
        writeDataLayer(newLayer, 'multipass', whiteMultipass);
        writeDataLayer(newLayer, 'repeat', whiteRepeat);
      } else {
        const { strength } = params[i]!;

        writeDataLayer(newLayer, 'printingStrength', strength);
      }

      placeAboveOriginal(newLayer);
      newLayers.push(newLayer);

      if (!data) continue;

      const newImage = createImage(data);

      newLayer.appendChild(newImage);

      const promise = updateImageDisplay(newImage, { rejectOnError: true });

      promises.push(promise);
    }
  }

  await Promise.all(promises);

  deleteLayerByName(layerName, { parentCmd: batchCmd });

  layerManager.identifyLayers();

  // The repaint can still be reading the temporary URLs when the caller starts cleanup.
  await Promise.all(newLayers.map((layer) => updateLayerColor(layer)));

  selectionManager.clearSelection();

  return newLayers;
};

const splitFullColorLayer = async (
  layerName: string,
  { addToHistory = true }: { addToHistory?: boolean } = {},
): Promise<null | { cmd: IBatchCommand; newLayers: Element[] }> => {
  const operation = startSplit();

  try {
    const newLayers = await splitLayer(layerName, operation);

    if (!newLayers) return null;

    if (addToHistory && !operation.cmd.isEmpty()) undoManager.addCommandToHistory(operation.cmd);

    return { cmd: operation.cmd, newLayers };
  } catch (error) {
    operation.revert();
    throw error;
  }
};

export const tempSplitFullColorLayers = async (showProgress = true): Promise<() => void> => {
  const operation = startSplit();
  const definitions: ReadonlyArray<string> = CanvasElements.defElems;

  try {
    for (const layer of layerManager.getAllLayers()) {
      const group = layer.getGroup();

      if (group.getAttribute('display') === 'none' || !getData(group, 'fullcolor')) continue;

      if (Array.from(group.children).every((child) => definitions.includes(child.tagName))) continue;

      await splitLayer(layer.getName(), operation, showProgress);
    }

    return operation.revert;
  } catch (error) {
    // The exporter has no cleanup callback until every layer succeeds.
    operation.revert();
    throw error;
  }
};

export default splitFullColorLayer;
