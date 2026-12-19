import NS from '@core/app/constants/namespaces';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import history from '@core/app/svgedit/history/history';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selector from '@core/app/svgedit/selector';
import findDefs from '@core/app/svgedit/utils/findDef';
import workareaManager from '@core/app/svgedit/workarea';
import { getCurrentUser } from '@core/helpers/api/flux-id';
import updateLayerColor from '@core/helpers/color/updateLayerColor';
import fontHelper from '@core/helpers/fonts/fontHelper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { WebFont } from '@core/interfaces/IFont';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import selectionManager from '../../selection';

import { parseProjectSvg } from './parseProjectSvg';
import { prepareProjectLayers } from './projectLayerPresentation';

let svgedit: {
  browser: { isGecko: () => boolean };
  path: { clearData: () => void };
  transformlist: { resetListMap: () => void };
};
let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
  svgedit = globalSVG.Edit;
});

const postContentChange = (resetView = true) => {
  const svgContent = document.getElementById('svgcontent')!;

  svgCanvas.resetCurrentDrawing(svgContent);
  layerManager.reset(svgContent as unknown as SVGSVGElement);

  // Used for embeded image for ext-imagelib, can be removed if ext-imagelib is removed
  svgContent.querySelectorAll('image').forEach((image) => {
    const val = svgCanvas.getHref(image);

    if (val) {
      if (val.indexOf('data:') === 0) {
        // Already embedded. Re-encoding this PNG would cache a second copy with
        // the entire original data URL escaped inside its metadata.
        const m = val.match(/svgedit_url=(.*?);/);

        if (!m) return;

        const url = decodeURIComponent(m[1]);
        const tempImage = new Image();

        tempImage.onload = () => {
          image.setAttributeNS(NS.XLINK, 'xlink:href', url);
        };
        tempImage.src = url;
      }

      svgCanvas.embedImage(val);
    }
  });

  // If there is svg in svgcontent, not likely for current design
  svgContent.querySelectorAll('svg').forEach((svg) => {
    if (svg.closest('defs')) {
      return;
    }

    svgCanvas.uniquifyElems(svg);

    const { parentElement } = svg;

    if (parentElement?.childNodes.length === 1 && parentElement?.nodeName === 'g') {
      parentElement.id = parentElement.id || svgCanvas.getNextId();
    } else {
      svgCanvas.groupSvgElem(svg);
    }
  });

  // Check monotype fonts and load font files
  const user = getCurrentUser();

  svgContent.querySelectorAll('text').forEach(async (text) => {
    await fontHelper.getMonotypeFonts();

    const font = fontHelper.findFont({
      postscriptName: text.getAttribute('font-postscript')!,
    }) as WebFont;
    const { success } = await fontHelper.applyMonotypeStyle(font, user, true);

    return success;
  });

  if (svgedit.browser.isGecko()) {
    const defs = findDefs();

    svgContent.querySelectorAll('linearGradient, radialGradient, pattern').forEach((elem) => {
      defs.appendChild(elem);
    });
  }

  svgCanvas.convertGradients(svgContent);

  const { pxDisplayHeight, pxHeight, pxWidth } = getWorkarea(useDocumentStore.getState().workarea);

  svgContent.setAttribute('id', 'svgcontent');
  svgContent.setAttribute('overflow', 'visible');
  svgContent.setAttribute('width', pxWidth?.toString());
  svgContent.setAttribute('height', (pxDisplayHeight ?? pxHeight)?.toString());
  svgContent.setAttribute('viewBox', `0 0 ${pxWidth} ${pxDisplayHeight ?? pxHeight}`);

  layerManager.identifyLayers();

  const visElemQuery = 'a,circle,ellipse,foreignObject,g,image,line,path,polygon,polyline,rect,svg,text,tspan,use';

  svgContent.querySelectorAll('g.layer').forEach((layer) => {
    layer.querySelectorAll(visElemQuery).forEach((elem) => {
      if (!elem.id) elem.setAttribute('id', svgCanvas.getNextId());
    });
  });
  // reset transform lists
  svgedit.transformlist.resetListMap();
  selectionManager.clearSelection();
  svgedit.path.clearData();
  document.querySelector('#svgroot')!.appendChild(selector.getSelectorManager().selectorParentGroup);

  const layers: SVGGElement[] = Array.from(svgContent.querySelectorAll(':scope > g.layer'));

  layers.forEach((layer) => {
    updateLayerColor(layer);

    const childNodes = Array.from(layer.childNodes);

    while (childNodes.length > 0) {
      const child = childNodes.pop();

      if (!(child instanceof SVGElement)) continue;

      if (child.tagName !== 'g') {
        child.addEventListener('mouseover', svgCanvas.handleGenerateSensorArea);
        child.addEventListener('mouseleave', svgCanvas.handleGenerateSensorArea);
      } else {
        childNodes.push(...Array.from(child.childNodes));
      }
    }
  });

  if (resetView) workareaManager.resetView();
};

/** Install a detached project. Never leave a failed swap in the DOM or the drawing cache. */
const installProject = (newDoc: Document, resetView: boolean): IBatchCommand => {
  prepareProjectLayers(newDoc.documentElement);
  svgCanvas.prepareSvg(newDoc);

  const next = document.adoptNode(newDoc.documentElement);

  next.id = 'svgcontent';

  const previous = svgCanvas.getContentElem();
  const parent = previous.parentNode!;

  const { activeCanvasId } = useCanvasesStore.getState();
  const currentLayer = layerManager.getCurrentLayerName();
  const selectedLayers = layerManager.getSelectedLayers();
  const selection = [...selectionManager.getSelectedElements(true)];
  const batch = new history.BatchCommand('Set Svg Content');

  selectionManager.clearSelection();

  const remove = new history.RemoveElementCommand(previous, previous.nextSibling, parent);

  parent.replaceChild(next, previous);
  batch.addSubCommand(remove);
  batch.addSubCommand(new history.InsertElementCommand(next));

  batch.onAfter = () => {
    // A failed import unapplies its private batch without the undo manager's event
    // handler. Restore the live canvas pointer and the user's active layer too.
    const rollback = previous.isConnected && svgCanvas.getContentElem() !== previous;

    svgCanvas.setContentElem(previous.isConnected ? previous : next);

    if (rollback) {
      svgCanvas.resetCurrentDrawing(previous);
      layerManager.reset(previous as unknown as SVGSVGElement);
      layerManager.resync(activeCanvasId);
      layerManager.setSelectedLayers(selectedLayers, currentLayer);

      if (selection.length) selectionManager.multiSelect(selection);

      svgedit.transformlist.resetListMap();
    } else {
      postContentChange();
    }
  };

  try {
    svgCanvas.setContentElem(next);
    postContentChange(resetView);
  } catch (error) {
    batch.unapply();
    throw error;
  }

  return batch;
};

// svgCanvas.setSvgString still accepts raw XML and returns a falsy result on failure.
const setSvgContent = (source: Document | string): IBatchCommand | null => {
  try {
    // Project callers reset the view once the rest of the load succeeds.
    return typeof source === 'string' ? installProject(parseProjectSvg(source), true) : installProject(source, false);
  } catch (error) {
    console.error('Failed to set SVG content', error);

    return null;
  }
};

export default setSvgContent;
