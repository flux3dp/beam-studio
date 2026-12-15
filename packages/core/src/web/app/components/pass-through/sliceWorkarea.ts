import constant from '@core/app/actions/beambox/constant';
import progressCaller from '@core/app/actions/progress-caller';
import type { AddOnInfo } from '@core/app/constants/addOn';
import NS from '@core/app/constants/namespaces';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { isMultiCanvasDocument } from '@core/app/stores/canvases/canvasesStore';
import { changeDocumentStoreValue, useDocumentStore } from '@core/app/stores/documentStore';
import { remapGroupIds } from '@core/app/svgedit/group/crossLayerGroup';
import history from '@core/app/svgedit/history/history';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import { handlePastedRef } from '@core/app/svgedit/operations/clipboard';
import { deleteUseRef } from '@core/app/svgedit/operations/delete';
import { prepareSymbolsForSlice } from '@core/app/svgedit/symbolDef/layerOps';
import { recalculateDimensions } from '@core/app/svgedit/transform/recalculate';
import findDefs from '@core/app/svgedit/utils/findDef';
import { getBBox } from '@core/app/svgedit/utils/getBBox';
import workareaManager from '@core/app/svgedit/workarea';
import { getDocumentGeneration } from '@core/helpers/browserCopies/signals';
import updateElementColor from '@core/helpers/color/updateElementColor';
import i18n from '@core/helpers/i18n';
import { CopiedReferences } from '@core/helpers/layer/copiedReferences';
import { cloneLayerConfig, writeDataLayer } from '@core/helpers/layer/layer-config-helper';
import { createLayer, getLayerName } from '@core/helpers/layer/layer-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type { GuideMark } from '@core/interfaces/IPassThrough';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { PassThroughCanvasManager } from './canvasManager';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

interface SliceOptions {
  addOnInfo?: AddOnInfo;
  guideMark?: GuideMark;
  parentCmd?: IBatchCommand;
  refLayers?: boolean;
}

const createSections = async (
  sliceHeight: number,
  opt: SliceOptions,
  batchCmd: IBatchCommand,
  isCurrent: () => boolean,
): Promise<void> => {
  const lang = i18n.lang.pass_through;
  const { addOnInfo, guideMark = { show: false, width: 40, x: 0 }, parentCmd, refLayers } = opt;
  const { dpmm } = constant;
  const workarea = useDocumentStore.getState().workarea;
  const workareaObj = getWorkarea(workarea);
  const sliceHeightPx = sliceHeight * dpmm;
  const defs = findDefs();
  const { height: workareaHeight, width } = workareaManager;
  const topPadding = (workareaObj.height - sliceHeight) / 2;
  const topPaddingPx = topPadding * dpmm;
  const refImageBase64s = refLayers
    ? await PassThroughCanvasManager.getInstance()?.generateRefImage(topPaddingPx)
    : null;

  if (!isCurrent()) throw new Error('Drawing changed while preparing reference layers');

  const generateGuideMark = () => {
    if (guideMark.show) {
      const { width: lineWidth, x } = guideMark;
      const { layer: newLayer } = createLayer(lang.guide_mark, {
        hexCode: '#9745ff',
        initConfig: true,
        parentCmd: batchCmd,
      });

      const start = document.createElementNS(NS.SVG, 'path') as SVGPathElement;
      const left = ((x - lineWidth / 2) * dpmm).toFixed(2);
      const right = ((x + lineWidth / 2) * dpmm).toFixed(2);
      const halfHeight = (lineWidth / Math.sqrt(3)) * dpmm;
      const startMid = Math.max(topPaddingPx, (addOnInfo?.passThrough?.minY ?? 0) + halfHeight);
      const startTop = (startMid - halfHeight).toFixed(2);
      const startBottom = (startMid + halfHeight).toFixed(2);
      const endMid = topPaddingPx + sliceHeightPx;
      const endTop = (endMid - halfHeight).toFixed(2);
      const endBottom = (endMid + halfHeight).toFixed(2);

      start.setAttribute(
        'd',
        `M ${left} ${startMid} L ${right} ${startTop} L ${right} ${startBottom} L ${left} ${startMid} Z`,
      );
      start.setAttribute('stroke', '#9745ff');
      start.setAttribute('fill', 'none');
      start.setAttribute('vector-effect', 'non-scaling-stroke');
      start.id = svgCanvas.getNextId();
      newLayer.appendChild(start);

      const end = start.cloneNode(true) as SVGPathElement;

      end.setAttribute('d', `M ${left} ${endMid} L ${right} ${endTop} L ${right} ${endBottom} L ${left} ${endMid} Z`);
      end.id = svgCanvas.getNextId();
      newLayer.appendChild(end);
      updateElementColor(start);
      updateElementColor(end);
    }
  };

  const clonedLayers = Array.from(document.querySelectorAll('#svgcontent > .layer')).map((layer) => {
    const name = getLayerName(layer);
    const clonedLayer = layer.cloneNode(true) as SVGGElement;

    clonedLayer.querySelectorAll('title').forEach((el) => el.remove());
    clonedLayer.querySelector('filter')?.remove();
    clonedLayer.id = `passThroughRef_${Date.now()}`;
    defs.appendChild(clonedLayer);

    let bbox: DOMRect;

    try {
      bbox = clonedLayer.getBBox();
    } finally {
      clonedLayer.remove();
    }

    if (bbox.height + bbox.y > workareaHeight) {
      bbox.height = workareaHeight - bbox.y;
    }

    if (bbox.y < 0) {
      bbox.height += bbox.y;
      bbox.y = 0;
    }

    return { bbox, element: clonedLayer, hasNewLayer: false, name, origLayer: layer };
  });

  const containers: SVGGElement[] = [];

  for (let i = Math.ceil(workareaHeight / sliceHeightPx) - 1; i >= 0; i -= 1) {
    const start = i * sliceHeightPx;
    const end = Math.min((i + 1) * sliceHeightPx, workareaHeight);
    let anyLayer = false;
    const references = new CopiedReferences();
    const copies: Element[] = [];

    for (let j = 0; j < clonedLayers.length; j += 1) {
      const { bbox, element, name } = clonedLayers[j];
      const { height, width: bboxW, y } = bbox;

      if (bboxW === 0 || height === 0 || y + height < start || y > end) {
        continue;
      }

      anyLayer = true;
      clonedLayers[j].hasNewLayer = true;

      const { layer, name: newLayerName } = createLayer(`${toDisplayLayerName(name)} - ${i + 1}`, {
        parentCmd: batchCmd,
      });

      cloneLayerConfig(newLayerName, name);
      layer.setAttribute('data-lock', 'true');

      if (i > 0) {
        layer.setAttribute('display', 'none');
      }

      const container = document.createElementNS(NS.SVG, 'g') as SVGGElement;

      container.setAttribute('transform', `translate(0, ${topPaddingPx - start})`);
      for (let k = 0; k < element.children.length; k += 1) {
        const child = element.children[k] as SVGGraphicsElement;

        const copy = child.cloneNode(true) as SVGGraphicsElement;

        // Links to local clips, text paths and gradients follow the IDs in this section.
        for (const node of [copy, ...copy.querySelectorAll('[id]')]) {
          if (node.id) node.id = svgCanvas.getNextId();
        }
        references.collect(child, copy);
        container.appendChild(copy);
      }
      container.id = svgCanvas.getNextId();
      container.setAttribute('data-pass-through', '1');
      layer.appendChild(container);

      const children = Array.from(container.childNodes);

      for (let k = children.length - 1; k >= 0; k -= 1) {
        const child = children[k] as SVGGraphicsElement;

        if (!['clipPath', 'defs', 'text', 'use'].includes(child.tagName)) {
          const { height: childH, y: childY } = getBBox(child, { ignoreRotation: false });

          if (childY + childH < start || childY > end) {
            child.remove();
          }
        }
      }
      recalculateDimensions(container);

      containers.push(container);
      copies.push(...container.children);

      const clipPath = document.createElementNS(NS.SVG, 'clipPath') as SVGClipPathElement;
      const clipRect = document.createElementNS(NS.SVG, 'rect') as SVGRectElement;

      clipPath.appendChild(clipRect);
      clipRect.setAttribute('x', '0');
      clipRect.setAttribute('y', topPaddingPx.toString());
      clipRect.setAttribute('width', width.toString());
      clipRect.setAttribute('height', (end - start).toString());
      clipPath.id = svgCanvas.getNextId();

      // wrap container with clipPath
      const g = document.createElementNS(NS.SVG, 'g') as SVGGElement;

      g.id = svgCanvas.getNextId();
      g.setAttribute('clip-path', `url(#${clipPath.id})`);
      while (container.firstChild) {
        g.appendChild(container.firstChild);
      }
      container.appendChild(g);
      container.insertBefore(clipPath, container.firstChild);
    }

    references.resolve();
    remapGroupIds(copies);

    if (anyLayer && refImageBase64s?.[i]) {
      const { layer } = createLayer(`${lang.ref_layer_name}-${i + 1}`, {
        initConfig: true,
        parentCmd: batchCmd,
      });

      layer.setAttribute('data-lock', 'true');

      if (i > 0) {
        layer.setAttribute('display', 'none');
      }

      writeDataLayer(layer, 'fullcolor', true);
      writeDataLayer(layer, 'ref', true);
      writeDataLayer(layer, 'repeat', 0);

      const image = document.createElementNS(NS.SVG, 'image') as SVGImageElement;

      image.setAttribute('x', '0');
      image.setAttribute('y', '0');
      image.setAttribute('width', width.toString());
      image.setAttribute('height', topPaddingPx.toString());
      image.setAttributeNS(NS.XLINK, 'xlink:href', refImageBase64s![i]!);
      layer.appendChild(image);
    }
  }

  // Keep generated definitions in the same undo step. Wait for every preview before rollback.
  const results = await Promise.allSettled(
    containers.map((container) => handlePastedRef(container, { parentCmd: batchCmd })),
  );
  const failed = results.find((result) => result.status === 'rejected');

  if (failed) throw failed.reason;

  if (!isCurrent()) throw new Error('Drawing changed while preparing sections');

  clonedLayers.forEach(({ hasNewLayer, origLayer }) => {
    if (hasNewLayer) {
      const { nextSibling } = origLayer;
      const parent = origLayer.parentNode!;

      origLayer.remove();
      batchCmd.addSubCommand(new history.RemoveElementCommand(origLayer, nextSibling, parent));

      const uses = origLayer.querySelectorAll('use');

      uses.forEach((use) => deleteUseRef(use, { parentCmd: batchCmd }));
    }
  });
  generateGuideMark();
  changeDocumentStoreValue('pass-through', false, { parentCmd: batchCmd });

  layerManager.identifyLayers();
  layerManager.setSelectedLayers([]);

  if (parentCmd) {
    parentCmd.addSubCommand(batchCmd);
  } else {
    svgCanvas.undoMgr.addCommandToHistory(batchCmd);
  }
};

const sliceWorkarea = async (sliceHeight: number, opt: SliceOptions = {}): Promise<void> => {
  const progressId = 'slice-workarea';
  const content = document.getElementById('svgcontent');
  const generation = getDocumentGeneration();
  const isCurrent = () =>
    content?.isConnected === true && generation === getDocumentGeneration() && !isMultiCanvasDocument();

  if (!isCurrent() || !Number.isFinite(sliceHeight) || sliceHeight <= 0) throw new Error('Invalid workarea');

  const batch = new history.BatchCommand('Slice Workarea');
  const current = layerManager.getCurrentLayerName();
  const selected = [...layerManager.getSelectedLayers()];

  try {
    // Unlink before copying the parts, in the same rollback and undo scope as the slices.
    if (!(await prepareSymbolsForSlice(batch))) return;

    if (!isCurrent()) throw new Error('Workarea changed during slicing');

    progressCaller.openNonstopProgress({ id: progressId, message: i18n.lang.pass_through.exporting, showTips: true });
    await createSections(sliceHeight, opt, batch, isCurrent);
  } catch (error) {
    if (!batch.isEmpty()) {
      batch.unapply();

      if (isCurrent()) {
        layerManager.resync();
        layerManager.setSelectedLayers(selected, current ?? undefined);
      }
    }

    throw error;
  } finally {
    progressCaller.popById(progressId);
  }
};

export default sliceWorkarea;
