import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { stripCanvasOwnership } from '@core/app/svgedit/canvases/registry';
import history from '@core/app/svgedit/history/history';
import appendUseElement from '@core/app/svgedit/operations/import/appendUseElement';
import parseSvg from '@core/app/svgedit/operations/parseSvg';
import updateElementColor from '@core/helpers/color/updateElementColor';
import { removeDefaultLayerIfEmpty } from '@core/helpers/layer/deleteLayer';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';
import { getDefaultModule } from '@core/helpers/layer-module/layer-module-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import symbolMaker from '@core/helpers/symbol-helper/symbolMaker';
import type { IBatchCommand, ICommand } from '@core/interfaces/IHistory';
import type { ImportType } from '@core/interfaces/ImportSvg';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { getBBox } from '../../utils/getBBox';

import { captureImportDestination } from './vectorImport/destination';
import { removeRedundantStrokeClips } from './vectorImport/redundantClips';

let svgedit: any;
let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
  svgedit = globalSVG.Edit;
});

/** The layers one import created, by requested name, shared by its parts (strokes, colours, layers) */
const importLayerNames = new WeakMap<object, Map<string, string>>();

export const getImportLayerNames = (importCmd: object): Map<string, string> => {
  const names = importLayerNames.get(importCmd) ?? new Map<string, string>();

  importLayerNames.set(importCmd, names);

  return names;
};

const importSvgString = async (
  source: Document | string,
  {
    hidden = false,
    layerName,
    parentCmd,
    removeDefaultLayer = true,
    targetModule = getDefaultModule(),
    type = 'nolayer',
  }: {
    hidden?: boolean;
    layerName?: string;
    parentCmd?: IBatchCommand;
    removeDefaultLayer?: boolean;
    targetModule?: LayerModuleType;
    type?: ImportType;
  },
): Promise<SVGUseElement[]> => {
  const { discardDetached, isCurrent } = captureImportDestination();
  const batchCmd = new history.BatchCommand('Import Image');

  function setDataXform(use_el: SVGUseElement, isImageTrace: boolean) {
    const bb = getBBox(use_el, { ignoreTransform: true });
    let dataXform = '';

    if (isImageTrace) {
      dataXform = `x=0 y=0 width=${bb.width} height=${bb.height}`;
    } else {
      $.each(bb, (key: string, value) => {
        dataXform = `${dataXform}${key}=${value} `;
      });
    }

    use_el.setAttribute('data-xform', dataXform);

    return use_el;
  }

  const newDoc = typeof source === 'string' ? svgedit.utilities.text2xml(source) : source;

  if (typeof source === 'string') {
    svgCanvas.prepareSvg(newDoc);
  } else {
    await svgCanvas.prepareDividedSvg(newDoc, isCurrent);

    if (!isCurrent()) return [];

    removeRedundantStrokeClips(newDoc);
  }

  const svg = document.adoptNode(newDoc.documentElement);

  // added artwork belongs to the canvas being edited, whatever canvas it came from
  stripCanvasOwnership(svg);

  const { symbols } = parseSvg(batchCmd, svg, type);
  const layerNames = getImportLayerNames(parentCmd ?? batchCmd);

  const results = symbols
    .map((symbol) => appendUseElement(symbol, { hidden, layerName, layerNames, targetModule, type }))
    .filter((res): res is { command: ICommand; element: SVGUseElement } => Boolean(res));

  const commands = results.map(({ command }) => command);

  commands.forEach((cmd) => {
    if (cmd) {
      batchCmd.addSubCommand(cmd);
    }
  });

  const useElements = results.map(({ element }) => element);

  useElements.forEach((elem) => {
    elem.addEventListener('mouseover', svgCanvas.handleGenerateSensorArea);
    elem.addEventListener('mouseleave', svgCanvas.handleGenerateSensorArea);
  });

  useElements.forEach((element) => setDataXform(element, type === 'image-trace'));

  await Promise.all(
    useElements.map(async (element) => {
      const refId = svgCanvas.getHref(element);
      const symbol = document.querySelector(refId) as SVGSymbolElement;
      const layer = getObjectLayer(element as SVGUseElement)?.elem;
      const imageSymbol = await symbolMaker.makeImageSymbol(symbol, {
        fullColor: layer?.getAttribute('data-fullcolor') === '1',
        parentCmd: batchCmd,
      });

      if (imageSymbol && isCurrent()) {
        svgCanvas.setHref(element, `#${imageSymbol.id}`);
        updateElementColor(element);
      }
    }),
  );

  if (!isCurrent()) {
    discardDetached(batchCmd);

    return [];
  }

  if (useElements.length > 0 && removeDefaultLayer) {
    removeDefaultLayerIfEmpty({ parentCmd: batchCmd });
  }

  if (!batchCmd.isEmpty()) {
    if (parentCmd) {
      parentCmd.addSubCommand(batchCmd);
    } else {
      svgCanvas.addCommandToHistory(batchCmd);
    }
  }

  if (!hidden) {
    svgCanvas.call('changed', [document.getElementById('svgcontent')]);
  }

  return useElements;
};

export default importSvgString;
