import { SVGPathData as SVG } from 'svg-pathdata';

import constant, { promarkModels } from '@core/app/actions/beambox/constant';
import {
  artworkNodes,
  captureArtwork,
  layerSignature,
} from '@core/app/components/dialogs/MaterialTestGeneratorPanel/samples/geometry';
import { presetNames } from '@core/app/constants/presetNames';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { isLaserOutputLayer } from '@core/app/svgedit/commonLine/eligibility';
import { shapePath } from '@core/app/svgedit/dashes/geometry';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { getDocumentGeneration } from '@core/helpers/browserCopies/signals';
import { isTransparentPaint } from '@core/helpers/color/isTransparentPaint';
import { getPromarkInfo } from '@core/helpers/device/promark/promark-info';
import { isFilled } from '@core/helpers/layer/check-cut-layer-fill';
import { getData } from '@core/helpers/layer/layer-config-helper';

import { hasLaserModule } from './sampleLimits';
import type { Piece } from './types';

export interface Source extends Piece {
  element: SVGGraphicsElement;
  fill: boolean;
  group: SVGGElement;
  textMatrix?: DOMMatrix;
}
export const shapes = 'path,polygon,polyline,rect,ellipse,circle,line,text';
export const drawable = (layer: SVGGElement) =>
  Array.from(layer.querySelectorAll<SVGGraphicsElement>(shapes)).filter(
    (node) => !node.closest('defs,filter,mask,clipPath,marker,pattern,symbol'),
  );

export function mapped(d: string, m: DOMMatrix, outputScale = 1) {
  const { a, b, c, d: y, e, f } = m;

  if (![a, b, c, y, e, f].every(Number.isFinite) || Math.abs(a * y - b * c) < 1e-12) {
    throw new RangeError('Invalid canvas matrix');
  }

  // Chromium can narrow DOMMatrix.scale(0.1) to float32. Scaling there
  // accumulates a new micrometre fraction on every partial repair, so a
  // previously joined tip can separate from its untouched neighbour.
  return new SVG(d)
    .toAbs()
    .normalizeHVZ(false)
    .matrix(a * outputScale, b * outputScale, c * outputScale, y * outputScale, e * outputScale, f * outputScale)
    .round(1e6)
    .encode();
}

function read(node: SVGGraphicsElement, group: SVGGElement, selected: boolean, layer: string): null | Source {
  const style = getComputedStyle(node);

  if (
    !node.id ||
    node.closest(
      '[data-lock="true"],.lock,[data-imageborder],[data-stl],[data-bitmap-instance],[data-text-guide],[mask],[data-text-guide-frame],[data-vt-type],g:not(.layer)[clip-path]',
    ) ||
    node.hasAttribute('clip-path') ||
    (style.strokeDasharray &&
      style.strokeDasharray !== 'none' &&
      style.strokeDasharray.split(/[\s,]+/).some((length) => Number.parseFloat(length) !== 0))
  ) {
    return null;
  }

  for (let parent: Element | null = node; parent && parent !== group; parent = parent.parentElement) {
    const css = parent === node ? style : getComputedStyle(parent);

    if (
      // A descendant can override visibility, but not an ancestor's display or opacity.
      (parent === node && (style.visibility === 'hidden' || style.visibility === 'collapse')) ||
      css.display === 'none' ||
      css.opacity === '0' ||
      (css.clipPath && css.clipPath !== 'none') ||
      (css.maskImage && css.maskImage !== 'none')
    ) {
      return null;
    }
  }

  const fill = node.localName !== 'line' && isFilled(node, style);

  if (
    !fill &&
    (isTransparentPaint(style.stroke) || style.strokeOpacity === '0' || Number.parseFloat(style.strokeWidth) === 0)
  ) {
    return null;
  }

  const m = matrixToCanvas(node);
  let data: string;
  const text = node.localName === 'text';

  if (text) {
    if (node.querySelector('textPath') || !node.textContent?.trim()) return null;

    const box = node.getBBox();

    data = 'M' + box.x + ' ' + box.y + 'h' + box.width + 'v' + box.height + 'h-' + box.width + 'Z';
  } else {
    data = shapePath(node);
  }

  if (!data || data.length > 300000) return null;

  const d = mapped(data, m, 1 / constant.dpmm);
  const { maxX, maxY, minX, minY } = new SVG(d).getBounds();

  if (![maxX, maxY, minX, minY].every(Number.isFinite) || (minX === maxX && minY === maxY)) return null;

  return {
    d,
    element: node,
    fill,
    group,
    height: maxY - minY,
    id: node.id,
    layer,
    selected,
    textMatrix: text ? new DOMMatrix().scale(1 / constant.dpmm).multiply(m) : undefined,
    width: maxX - minX,
    x: minX,
    y: minY,
  };
}

function settings() {
  const s = useDocumentStore.getState();

  return JSON.stringify([
    s.workarea,
    s.rotary_mode,
    s.borderless,
    s['enable-autofocus'],
    s['enable-diode'],
    s['enable-1064'],
    s['enable-4c'],
    s['customized-dimension']?.[s.workarea],
    s.workarea === 'fhx2rf' && useCanvasStore.getState().watt,
    promarkModels.has(s.workarea) && getPromarkInfo(),
    isInnerEngravingActive(),
    getDocumentGeneration(),
  ]);
}

// The standard artwork snapshot includes the layer itself. A gauge has no
// process settings yet, so guard just its drawn children plus signatureOf.
function captureGauge(group: SVGGElement) {
  const nodes = artworkNodes(group);
  const saved = nodes.map((node) => node.outerHTML);

  return () => {
    const current = artworkNodes(group);

    return (
      current.length === nodes.length && current.every((node, i) => node === nodes[i] && node.outerHTML === saved[i])
    );
  };
}

export function watchCanvas(canvas: string, gauge = false) {
  // A fit gauge is initially unconfigured. Accept power and speed changes, never kerf or geometry.
  const signatureOf = (group: SVGGElement) =>
    gauge
      ? JSON.stringify([
          getData(group, 'kerf'),
          getData(group, 'module'),
          isLaserOutputLayer(group),
          group.getAttribute('transform'),
        ])
      : layerSignature(group);
  const snapshot = settings();
  const layers = layerManager.getCanvasLayers(canvas).map((l) => {
    const group = l.getGroup();

    return { current: gauge ? captureGauge(group) : captureArtwork(group), group, signature: signatureOf(group) };
  });

  return () => {
    const now = layerManager.getCanvasLayers(canvas);

    return (
      snapshot === settings() &&
      layers.length === now.length &&
      layers.every(
        ({ current, group, signature }, i) =>
          group.isConnected && now[i].getGroup() === group && signature === signatureOf(group) && current(),
      )
    );
  };
}

export function importedDrawings(canvas: string) {
  return layerManager.getCanvasLayers(canvas).flatMap((layer) => {
    const group = layer.getGroup();

    if (
      !isLaserOutputLayer(group) ||
      group.matches('[display="none"],[visibility="hidden"],[data-lock="true"],[data-text-guide-layer]')
    ) {
      return [];
    }

    return Array.from(
      group.querySelectorAll<SVGUseElement>(
        ':scope > use[data-svg="true"]:not([data-lock="true"],[display="none"],[data-vt-type],[data-bitmap-instance])',
      ),
    );
  });
}

// Score lines can touch cuts and engraved artwork can contain thousands of curves.
// They are useful for test pieces, but should never crowd out the actual cut outlines.
function isMark(group: Element) {
  return (
    group.getAttribute('data-template-score') === '1' ||
    presetNames[group.getAttribute('data-configName') ?? '']?.preset === 'engraving'
  );
}

export function captureScene() {
  const selected = new Set(
    selectionManager
      .getSelectedElements()
      .flatMap((el) => (selectionManager.isTempGroup(el) ? Array.from(el.children) : [el])),
  );

  if (selectionManager.isMultiSelecting) selectionManager.clearSelection();

  const state = useDocumentStore.getState();
  const canvas = layerManager.getActiveCanvasId();
  const { height, width } = getWorkarea(state.workarea);
  const sources: Source[] = [];
  const blocked = new Set<SVGGElement>();
  let skipped = 0;
  let bytes = 0;

  const layers = [...layerManager.getCanvasLayers(canvas)].sort(
    (a, b) => Number(isMark(a.getGroup())) - Number(isMark(b.getGroup())),
  );
  const omitted: string[] = [];

  for (const layer of layers) {
    const group = layer.getGroup();

    if (
      !isLaserOutputLayer(group) ||
      group.matches('[display="none"],[visibility="hidden"],[data-lock="true"],[data-text-guide-layer]')
    ) {
      continue;
    }

    if (group.querySelector('image,use')) {
      skipped++;
      blocked.add(group);
    }

    const nodes = drawable(group);
    const start = sources.length;
    const previous = bytes;
    const mark = isMark(group);

    for (const node of nodes) {
      if (
        sources.length >= 1800 ||
        bytes >= 1400000 ||
        (node.getAttribute('d')?.length ?? 0) > 300000 ||
        (mark && start + nodes.length > 1800)
      ) {
        if (!mark) throw new RangeError('Drawing exceeds the interactive limit');

        // Never offer a partial sample of an oversized engraving layer.
        sources.length = start;
        bytes = previous;
        omitted.push(layer.getDisplayName());
        break;
      }

      let result: null | Source = null;

      try {
        result = read(
          node,
          group,
          Array.from(selected).some((el) => el.contains(node)),
          layer.getDisplayName(),
        );
      } catch {
        /* Ignore malformed imported paths. */
      }

      if (!result) {
        skipped++;
        blocked.add(group);
        continue;
      }

      sources.push(result);
      bytes += result.d.length;
    }
  }

  const cuts = sources.filter((s) => !s.fill && !s.textMatrix && !isMark(s.group));

  // Include artwork outside the inspection, even layers omitted from sampling.
  // A translation is safe only if no mark could be left behind or covered.
  const canMove = (piece: Piece, dx: number, dy: number) => {
    const outlines = new Set(cuts.map((cut) => cut.element));
    const touch = (node: SVGGraphicsElement) => {
      const box = node.getBBox();
      const matrix = matrixToCanvas(node);
      const points = [box.x, box.x + box.width].flatMap((x) =>
        [box.y, box.y + box.height].map((y) => matrix.transformPoint({ x, y })),
      );
      const xs = points.map(({ x }) => x / constant.dpmm);
      const ys = points.map(({ y }) => y / constant.dpmm);

      return (
        Math.min(...xs) <= piece.x + piece.width + Math.max(0, dx) &&
        Math.max(...xs) >= piece.x + Math.min(0, dx) &&
        Math.min(...ys) <= piece.y + piece.height + Math.max(0, dy) &&
        Math.max(...ys) >= piece.y + Math.min(0, dy)
      );
    };

    for (const layer of layers) {
      const group = layer.getGroup();

      if (!touch(group)) continue;

      for (const el of group.querySelectorAll<SVGGraphicsElement>(shapes + ',image,use')) {
        if (!outlines.has(el) && touch(el)) return false;
      }
    }

    return true;
  };

  return {
    active: layerManager.getCurrentLayerElement(),
    bed: { height, width },
    blocked,
    canMove,
    canvas,
    current: watchCanvas(canvas),
    cuts,
    flat: !state.rotary_mode && !isInnerEngravingActive(),
    imports: importedDrawings(canvas).length,
    kerf: cuts.some((s) => Boolean(getData(s.group, 'kerf'))),
    omitted,
    sample: hasLaserModule(state.workarea) && !state.borderless,
    skipped,
    sources,
    workarea: state.workarea,
  };
}
export type Scene = ReturnType<typeof captureScene>;
