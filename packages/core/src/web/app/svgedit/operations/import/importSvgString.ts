import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { stripCanvasOwnership } from '@core/app/svgedit/canvases/registry';
import { setGroupIds } from '@core/app/svgedit/group/crossLayerGroup';
import history from '@core/app/svgedit/history/history';
import appendUseElement from '@core/app/svgedit/operations/import/appendUseElement';
import parseSvg from '@core/app/svgedit/operations/parseSvg';
import updateElementColor from '@core/helpers/color/updateElementColor';
import { removeDefaultLayerIfEmpty } from '@core/helpers/layer/deleteLayer';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';
import { getDefaultModule } from '@core/helpers/layer-module/layer-module-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import symbolMaker from '@core/helpers/symbol-helper/symbolMaker';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type { ImportType } from '@core/interfaces/ImportSvg';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { getBBox } from '../../utils/getBBox';

import { captureImportDestination } from './vectorImport/destination';
import { removeRedundantStrokeClips, separateOpaqueFills } from './vectorImport/redundantClips';

let svgedit: any;
let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
  svgedit = globalSVG.Edit;
});

/** The layers one import chose, by requested name, shared by its parts (strokes, colours, layers) */
const importLayerNames = new WeakMap<object, Map<string, string>>();

export const getImportLayerNames = (importCmd: object): Map<string, string> => {
  const names = importLayerNames.get(importCmd) ?? new Map<string, string>();

  importLayerNames.set(importCmd, names);

  return names;
};

// The image cache targets the size of the viewport, even for a tiny tile. Keep simple
// groups as vector uses in large sets, just as the editor does for dashed shapes.
function isSmallVector(symbol: SVGSymbolElement) {
  const paths = symbol.getElementsByTagName('path');

  if (paths.length > 64) return false;

  let length = 0;

  for (const path of paths) {
    length += path.getAttribute('d')?.length ?? 0;

    if (length > 32 * 1024) return false;
  }

  return true;
}

const importSvgString = async (
  source: Document | string,
  {
    hidden = false,
    layerName,
    parentCmd,
    removeDefaultLayer = true,
    sourceGroups,
    targetModule = getDefaultModule(),
    type = 'nolayer',
  }: {
    hidden?: boolean;
    layerName?: string;
    parentCmd?: IBatchCommand;
    removeDefaultLayer?: boolean;
    /** Fresh Beam group IDs keyed by the local divider's original path nodes. */
    sourceGroups?: WeakMap<Element, string[]>;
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

    if (type === 'color') separateOpaqueFills(newDoc);
  }

  const svg = document.adoptNode(newDoc.documentElement);

  // added artwork belongs to the canvas being edited, whatever canvas it came from
  stripCanvasOwnership(svg);

  const { symbolGroups, symbols } = parseSvg(batchCmd, svg, type, sourceGroups);
  const layerNames = getImportLayerNames(parentCmd ?? batchCmd);

  const placements = symbols.flatMap((symbol) => {
    const result = appendUseElement(symbol, { hidden, layerName, layerNames, targetModule, type });

    if (!result) return [];

    const { command, element } = result;
    const ids = symbolGroups?.get(symbol);

    if (ids) setGroupIds(element, ids);

    batchCmd.addSubCommand(command);

    return [{ element, symbol }];
  });

  const useElements = placements.map(({ element }) => element);

  useElements.forEach((elem) => {
    elem.addEventListener('mouseover', svgCanvas.handleGenerateSensorArea);
    elem.addEventListener('mouseleave', svgCanvas.handleGenerateSensorArea);
  });

  useElements.forEach((element) => setDataXform(element, type === 'image-trace'));

  // Each raster preview starts its own worker. Only queue placements that need it.
  const previews =
    symbolGroups && placements.length > 32
      ? placements.filter(({ element, symbol }) => {
          if (getObjectLayer(element)?.elem?.getAttribute('data-fullcolor') === '1' || !isSmallVector(symbol)) {
            return true;
          }

          symbol.setAttribute('data-fullcolor', '0');
          symbol.setAttribute('overflow', 'visible');

          return false;
        })
      : placements;
  const batchSize = symbolGroups ? 4 : previews.length;

  for (let i = 0; i < previews.length && isCurrent(); i += batchSize) {
    await Promise.all(
      previews.slice(i, i + batchSize).map(async ({ element, symbol }) => {
        const layer = getObjectLayer(element)?.elem;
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
  }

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
