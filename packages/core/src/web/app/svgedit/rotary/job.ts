import paper from 'paper';
import { SVGPathData } from 'svg-pathdata';

import NS from '@core/app/constants/namespaces';
import { href, setHref } from '@core/app/svgedit/bitmapInstances/model';
import { elementMatrix, shapePath } from '@core/app/svgedit/dashes/geometry';
import { dashShapes } from '@core/app/svgedit/dashes/pattern';
import { symbolDisplayStyle } from '@core/helpers/symbol-helper/symbolDisplayStyle';

import { renderBitmap } from '../warp/bitmap';
import type { Box } from '../warp/utils/field';
import { mapPath, preparePath } from '../warp/utils/path';
import { MAX_PIXELS } from '../warp/utils/raster';

import { isHidden, outputLayers } from './bounds';
import { exceedsLength, obscured, type Projection, rotaryField } from './geometry';
import { radians } from './ring';

const num = (node: Element, key: string) => Number(node.getAttribute(key));

function expandSymbol(use: SVGElement, symbols: Map<string, Element>) {
  const symbol = symbols.get(href(use));
  const css = symbol?.querySelector('style');

  if (
    !symbol ||
    symbol.hasAttribute('viewBox') ||
    symbol.querySelector('use') ||
    (css && css.textContent?.trim() !== symbolDisplayStyle(symbol).trim())
  ) {
    throw new Error('Unsupported rotary symbol');
  }

  const group = document.createElementNS(NS.SVG, 'g');

  for (const attr of use.attributes) {
    if (!['height', 'href', 'width', 'x', 'y'].includes(attr.localName)) {
      group.setAttributeNS(attr.namespaceURI, attr.name, attr.value);
    }
  }
  group.setAttribute(
    'transform',
    (use.getAttribute('transform') ?? '') + ' translate(' + num(use, 'x') + ' ' + num(use, 'y') + ')',
  );
  for (const child of symbol.children) {
    if (child.localName !== 'style') group.append(child.cloneNode(true));
  }
  for (const child of group.querySelectorAll('[id]')) child.removeAttribute('id');
  use.replaceWith(group);

  return group;
}

/** Bake into the already detached, single-job copy. The live editor, including its
 * symbol definitions and bitmap sources, is never a warp destination. */
export async function applyRotary(
  root: Element,
  p: Projection,
  box: Box,
  bed: Box,
  signal: AbortSignal,
  progress: (percent: number) => void,
) {
  if (root.isConnected || exceedsLength(p, box.width / 10) || obscured(p, box.width / 10)) {
    throw new Error('Rotary placement');
  }

  const shift = p.offsetX * 10;
  // Register at the centre of the inner band. A tilted spindle projects axial
  // lengths by cos(tilt). At the opposite wall the rotary tangent is reversed.
  const inner = p.ringTilt !== undefined;
  const sx = Math.cos(radians(p.ringTilt ?? 0));
  const tx = (1 - sx) * (box.x + box.width / 2) + sx * shift;
  const ty = 2 * box.y + box.height;
  const transform = inner ? 'matrix(' + sx + ' 0 0 -1 ' + tx + ' ' + ty + ') ' : 'translate(' + shift + ' 0) ';
  const field = p.autoWarp ? rotaryField(p, box) : null;
  const symbols = new Map(Array.from(root.querySelectorAll('symbol[id]'), (node) => ['#' + node.id, node]));
  const layers = outputLayers(root);
  let pixelCount = 0;
  let leafCount = 0;
  let start = performance.now();

  const check = (x: number, y: number) => {
    if (
      !Number.isFinite(x + y) ||
      x < bed.x - 0.001 ||
      x > bed.x + bed.width + 0.001 ||
      y < bed.y - 0.001 ||
      y > bed.y + bed.height + 0.001
    ) {
      throw new RangeError('Rotary work area');
    }
  };

  if (!field) {
    check(box.x * sx + tx, box.y);
    check((box.x + box.width) * sx + tx, box.y + box.height);
  }

  for (const [index, layer] of layers.entries()) {
    if (signal.aborted) throw signal.reason ?? new DOMException('Cancelled', 'AbortError');

    if (!field) {
      for (const element of layer.children) {
        if (!element.matches('g,image,text,use,' + dashShapes)) continue;

        element.setAttribute('transform', transform + (element.getAttribute('transform') ?? ''));
      }

      const bbox = layer.getAttribute('data-bbox')?.split(',').map(Number);

      if (bbox?.length === 4) {
        bbox[0] = bbox[0] * sx + tx;
        bbox[2] *= sx;

        if (inner) bbox[1] = ty - 2 * bed.y - bbox[1] - bbox[3];

        layer.setAttribute('data-bbox', bbox.join(','));
      }

      continue;
    }

    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    const include = (x: number, y: number) => {
      check(x, y);
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    };

    const visit = async (el: SVGElement, parent: paper.Matrix, depth: number): Promise<void> => {
      if (el.matches('title,desc,metadata,defs,filter,clipPath,mask,symbol,style') || isHidden(el)) return;

      if (
        ++leafCount > 50000 ||
        depth > 64 ||
        el.matches('[data-trapezoid],[mask],[data-stl]') ||
        el.style.transform ||
        el.style.clipPath ||
        el.style.mask ||
        (el.hasAttribute('clip-path') && el.getAttribute('clip-path') !== 'url(#scene_mask)')
      ) {
        throw new Error('Unsupported rotary artwork');
      }

      if (performance.now() - start > 12) {
        await new Promise((resolve) => setTimeout(resolve, 0));

        if (signal.aborted) throw signal.reason ?? new DOMException('Cancelled', 'AbortError');

        start = performance.now();
      }

      if (el.localName === 'use') el = expandSymbol(el, symbols);

      const matrix = elementMatrix(el, parent);

      el.removeAttribute('transform');

      if (el.localName === 'g') {
        for (const child of Array.from(el.children)) await visit(child as SVGElement, matrix, depth + 1);

        return;
      }

      if (el.localName === 'image') {
        const source = href(el);
        const x = num(el, 'x');
        const y = num(el, 'y');
        const width = num(el, 'width');
        const height = num(el, 'height');
        const aspect = el.getAttribute('preserveAspectRatio') || 'xMidYMid meet';

        if (
          !source.startsWith('data:image/') ||
          width <= 0 ||
          height <= 0 ||
          !['none', 'xMidYMid', 'xMidYMid meet'].includes(aspect)
        ) {
          throw new Error('Unsupported rotary image');
        }

        const corners = [
          [x, y],
          [x + width, y],
          [x, y + height],
        ].map(([px, py]) => {
          const pt = matrix.transform(new paper.Point(px, py));

          return { x: pt.x, y: pt.y };
        });
        // Job href is already processed for the layer's DPI and threshold. Keep its exact channels.
        const result = await renderBitmap(
          {
            box,
            image: {
              aspect,
              corners,
              display: source,
              fullColor: true,
              height,
              shading: false,
              source,
              threshold: 128,
              width,
            },
            points: [],
            rotary: p,
          },
          signal,
          (percent) => progress((index * 100 + percent) / layers.length),
        );

        pixelCount += result.pixels;

        if (pixelCount > 2 * MAX_PIXELS) throw new RangeError('Large rotary job');

        include(result.box.x, result.box.y);
        include(result.box.x + result.box.width, result.box.y + result.box.height);
        for (const [key, value] of Object.entries(result.box)) el.setAttribute(key, String(value));
        el.setAttribute('preserveAspectRatio', 'none');
        el.removeAttribute('origImage');
        setHref(el, result.display);

        return;
      }

      if (!el.matches(dashShapes)) throw new Error('Unsupported rotary element');

      const d = shapePath(el);

      if (!d) return;

      const world = new SVGPathData(d)
        .toAbs()
        .normalizeHVZ(false)
        .matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.tx, matrix.ty)
        .encode();
      const mapped = mapPath(preparePath(world, box), field);
      const path = document.createElementNS(NS.SVG, 'path');

      for (const attr of el.attributes) {
        if (
          ![
            'cx',
            'cy',
            'd',
            'data-vertex-corners',
            'height',
            'points',
            'r',
            'rx',
            'ry',
            'width',
            'x',
            'x1',
            'x2',
            'y',
            'y1',
            'y2',
          ].includes(attr.name)
        ) {
          path.setAttributeNS(attr.namespaceURI, attr.name, attr.value);
        }
      }
      path.setAttribute('d', mapped);

      const bounds = new SVGPathData(mapped).getBounds();

      include(bounds.minX, bounds.minY);
      include(bounds.maxX, bounds.maxY);
      el.replaceWith(path);
    };

    await visit(layer, new paper.Matrix(), 0);

    if (Number.isFinite(left) && layer.hasAttribute('data-bbox')) {
      layer.setAttribute('data-bbox', [left, top - bed.y, right - left, bottom - top].join(','));
    }

    progress(((index + 1) / layers.length) * 100);
  }
}
