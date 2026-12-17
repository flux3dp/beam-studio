import { SVGPathData as SVG } from 'svg-pathdata';

import constant from '@core/app/actions/beambox/constant';
import NS from '@core/app/constants/namespaces';
import { canSwitchCanvas, getAddCanvasBlocker } from '@core/app/svgedit/canvases/canvasManager';
import { BatchCommand, InsertElementCommand, RemoveElementCommand } from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import { cornerAttribute } from '@core/app/svgedit/vertexCorners/model';
import { getSVGCanvas } from '@core/helpers/svg-editor-helper';

import { mapped, type Scene, type Source } from './scene';

export function fits(d: string, { height, width }: Scene['bed']) {
  try {
    const { maxX, maxY, minX, minY } = new SVG(d).getBounds();

    return (
      [minX, minY, maxX, maxY].every(Number.isFinite) &&
      (minX < maxX || minY < maxY) &&
      minX >= -0.001 &&
      minY >= -0.001 &&
      maxX <= width + 0.001 &&
      maxY <= height + 0.001
    );
  } catch {
    return false;
  }
}

// The tool works in millimetres on the bed. Both destinations bake the source
// element's transform into the path and leave its parent groups untouched.
export function planEdits(scene: Scene, changes: Record<string, string>) {
  const edits: Array<{ d: string; item: Source }> = [];
  const cuts = new Map(scene.cuts.map((item) => [item.id, item]));

  if (cuts.size !== scene.cuts.length) return null;

  for (const [id, data] of Object.entries(changes)) {
    const item = cuts.get(id);

    if (!item || typeof data !== 'string' || (data && !fits(data, scene.bed))) return null;

    const d = data ? mapped(data, matrixToCanvas(item.element.parentElement).inverse().scale(constant.dpmm)) : '';

    edits.push({ d, item });
  }

  return edits;
}

const geometry = new Set([
  'cx',
  'cy',
  'd',
  'height',
  'points',
  'r',
  'rx',
  'ry',
  'sides',
  'transform',
  'width',
  'x',
  'x1',
  'x2',
  'y',
  'y1',
  'y2',
  'data-nodeTypes',
  'data-segInfo',
  cornerAttribute,
]);

export function editedPath(target: SVGGraphicsElement, d: string) {
  const next = target.ownerDocument.createElementNS(NS.SVG, 'path');

  for (const { name, namespaceURI, value } of Array.from(target.attributes)) {
    if (!geometry.has(name) && !name.startsWith('data-corner')) next.setAttributeNS(namespaceURI, name, value);
  }
  for (const child of target.children) {
    if (child.matches('title,desc')) next.append(child.cloneNode(true));
  }
  next.setAttribute('d', d);
  // A hairline from a scaled import can otherwise be nearly invisible at normal zoom.
  next.style.removeProperty('stroke-width');
  next.setAttribute('stroke-width', '1');
  next.setAttribute('vector-effect', 'non-scaling-stroke');

  return next;
}

const protectedObjects = [
  '.lock,[data-lock="true"],[data-tempgroup],[data-np="1"],[display="none"],[visibility="hidden"]',
  '[data-tabs],[data-code],[data-props],[data-params-label],[data-stl],[data-vt-type],[data-textpath-g]',
  '[data-text-guide],[data-text-guide-frame],[data-pnc-cut],[data-pnc-hidden],[data-pass-through]',
].join(',');

/** Apply a checked set of changes to the existing drawing as one ordinary editor history step. */
export function designOriginal(scene: Scene, changes: Record<string, string>): boolean {
  const batch = new BatchCommand('Edit cut outlines');

  try {
    // switchCanvas short-circuits for the active canvas, even while the editor is locked.
    if (
      !canSwitchCanvas() ||
      getAddCanvasBlocker() ||
      layerManager.getActiveCanvasId() !== scene.canvas ||
      !scene.current()
    ) {
      return false;
    }

    const edits = planEdits(scene, changes);

    if (!edits?.length) return false;

    const canvas = getSVGCanvas();
    const groups = new Set(layerManager.getCanvasLayers(scene.canvas).map((layer) => layer.getGroup()));
    const staged: Array<{ element: SVGGraphicsElement; next: null | SVGPathElement }> = [];
    const referenced = new Set<string>();

    // A guide or a linked instance can live on another sheet. Replacing its source
    // in place would change that sheet too, or strand the link after deletion.
    for (const link of document.querySelectorAll('#svgcontent :is(use,textPath,[data-text-guide])')) {
      const href = link.getAttribute('href') || link.getAttributeNS(NS.XLINK, 'href');
      const guide = link.getAttribute('data-text-guide');

      if (href?.startsWith('#')) referenced.add(href.slice(1));

      if (guide) referenced.add(guide);
    }

    for (const {
      d,
      item: { element, group, id },
    } of edits) {
      if (
        !groups.has(group) ||
        element.closest('g.layer') !== group ||
        !element.isSameNode(document.getElementById(id)) ||
        referenced.has(id) ||
        element.closest(protectedObjects)
      ) {
        return false;
      }

      const next = d ? editedPath(element, d) : null;

      if (next) {
        next.addEventListener('mouseover', canvas.handleGenerateSensorArea);
        next.addEventListener('mouseleave', canvas.handleGenerateSensorArea);
      }

      staged.push({ element, next });
    }

    for (const { element, next } of staged) {
      // Capture the sibling at the time of each edit. It may be an earlier replacement.
      const remove = new RemoveElementCommand(element, element.nextSibling, element.parentNode!);

      if (next) element.replaceWith(next);
      else element.remove();

      batch.addSubCommand(remove);

      if (next) batch.addSubCommand(new InsertElementCommand(next));
    }

    undoManager.addCommandToHistory(batch);
    canvas.call('changed', batch.elements());
    layerManager.checkVector();

    return true;
  } catch {
    // A listener can throw after the history entry is already visible. Never leave
    // an undo command pointing to a rolled-back change.
    if (undoManager.getLastCommand() === batch) return true;

    batch.unapply();

    return false;
  }
}
