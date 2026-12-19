import paper from 'paper';
import { SVGPathData } from 'svg-pathdata';

import NS from '@core/app/constants/namespaces';
import { imageForUse, isBitmapUse } from '@core/app/svgedit/bitmapInstances/model';
import { elementMatrix, shapePath } from '@core/app/svgedit/dashes/geometry';
import { dashArray, dashOffset, dashShapes, readPattern } from '@core/app/svgedit/dashes/pattern';
import { renderedLocalMatrix } from '@core/app/svgedit/utils/renderedLocalMatrix';
import { getPrintingColorFilterId } from '@core/helpers/color/printingColorFilter';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';
import getRealSymbol from '@core/helpers/symbol-helper/getRealSymbol';
import { symbolDisplayStyle } from '@core/helpers/symbol-helper/symbolDisplayStyle';

import type { BitmapInput, BitmapResult } from './bitmap';
import { renderBitmap } from './bitmap';
import { outlineText } from './outlineText';
import type { Box, Field, Point } from './utils/field';
import { mapPath, preparePath } from './utils/path';
import { MAX_PIXELS } from './utils/raster';

function sceneMatrix(el: SVGElement, parent: paper.Matrix) {
  if (!el.hasAttribute('transform-origin')) return elementMatrix(el, parent);

  const { a, b, c, d, e, f } = renderedLocalMatrix(el);

  return parent.clone().append(new paper.Matrix(a, b, c, d, e, f));
}

const protectedSelector =
  '[data-code],[data-props],[data-clipRect],[data-stl],[data-stl-photo],[data-stl-depth],[data-stl-point-cloud],[data-stl-kind],[data-np="1"],[data-lock="true"],.lock,[data-params-label],[data-textpath-g],[data-vt-type]:not([data-vt-type="0"]),[data-trapezoid],[clip-path],[mask],:not(image):not(use[data-bitmap="1"])[filter],[data-pnc-hidden],[data-pnc-cut],[data-pass-through],[data-textpath],[data-tabs],[data-stl-source]';
const retained = [
  'id',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  dashArray,
  dashOffset,
  'pathLength',
  'stroke-miterlimit',
  'stroke-opacity',
  'stroke-linecap',
  'stroke-linejoin',
  'opacity',
  'display',
  'visibility',
  'vector-effect',
  'data-ratiofixed',
  'data-object-name',
  'data-group-ids',
  'data-group-angles',
  'data-original-layer',
];

interface Leaf {
  d?: string;
  element: SVGElement;
  image?: BitmapInput;
  segments?: ReturnType<typeof preparePath>;
}

export interface Scene {
  box: Box;
  leaves: Leaf[];
  roots: SVGElement[];
  selected: SVGElement;
  templates: SVGElement[];
}

const node = (tag: string) => document.createElementNS(NS.SVG, tag) as SVGElement;
const number = (elem: Element, attr: string) => Number(elem.getAttribute(attr) || 0);

function canWarp(elem: Element | null): boolean {
  return Boolean(
    elem &&
      !elem.closest(protectedSelector) &&
      !elem.querySelector(protectedSelector) &&
      elem.matches('g,image,text,use,' + dashShapes),
  );
}

function hasGroupEffect(el: Element | null | undefined): boolean {
  for (let group = el; group?.localName === 'g'; group = group.parentElement) {
    const { style } = group as SVGGElement;

    if (['filter', 'clip-path', 'mask', 'mask-image'].some((key) => style.getPropertyValue(key))) return true;
  }

  return false;
}

function isImageDisplayFilter(el: SVGElement, filter: string, layerColor: null | string, fullColor: boolean): boolean {
  if (el.localName !== 'image') return false;

  const id = fullColor ? getPrintingColorFilterId(el) : layerColor && `filter${layerColor}`;

  if (!id || filter !== `url(#${id})`) return false;

  // Layer repaint can assign the reference before inserting its definition.
  const definition = el.ownerDocument.getElementById(id);

  if (!definition) return true;

  return (
    definition.matches(fullColor ? '#svg_defs defs > filter' : 'g.layer > filter') &&
    definition.childElementCount === 1 &&
    Boolean(definition.firstElementChild?.matches('feColorMatrix[type="matrix"]'))
  );
}

function copyPaint(from: Element, to: Element, laserSymbolStyle = false) {
  for (const name of retained) {
    const value = from.getAttribute(name);

    if (value !== null) to.setAttribute(name, value);
  }

  if (laserSymbolStyle) {
    // Materialize just the declarations added by symbolMaker for these selectors.
    if (from.matches('ellipse,circle,rect,path,polygon')) {
      if (from.getAttribute('fill') === 'none') {
        to.setAttribute('fill-opacity', '0');
        to.setAttribute('stroke-width', '1');
        to.setAttribute('stroke-opacity', '1');
        to.setAttribute('vector-effect', 'non-scaling-stroke');
      }

      if (from.matches('[stroke="none"],:not([stroke])')) {
        to.setAttribute('fill-opacity', '1');
        to.setAttribute('stroke-width', '0');
      }
    }

    if (from.hasAttribute('data-wireframe')) {
      to.setAttribute('stroke-width', '1');
      to.setAttribute('stroke-opacity', '1');
      to.setAttribute('opacity', '1');
      to.setAttribute('vector-effect', 'non-scaling-stroke');
    }
  }

  to.setAttribute('style', 'pointer-events:inherit');
}

export async function prepareScene(selected: SVGElement): Promise<Scene> {
  if (!canWarp(selected)) throw new Error('Unsupported selection');

  const temp = selected.getAttribute('data-tempgroup') === 'true';

  if (temp && selected.getAttribute('transform')) throw new Error('Pending selection transform');

  const roots = temp
    ? (Array.from(selected.children).filter(
        (el) => !el.hasAttribute('data-imageborder') && el.localName !== 'title',
      ) as SVGElement[])
    : [selected];
  const leaves: Leaf[] = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const include = (x: number, y: number) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };

  async function build(
    el: SVGElement,
    parent: paper.Matrix,
    fullColor: boolean,
    layerColor: null | string,
    laserSymbolStyle = false,
  ): Promise<SVGElement> {
    if (isBitmapUse(el)) {
      const image = imageForUse(el);

      if (!image) throw new Error('Missing bitmap source');

      el = image;
    }

    const filter = el.getAttribute('filter');

    if (
      (filter !== null && !isImageDisplayFilter(el, filter, layerColor, fullColor)) ||
      el.matches(protectedSelector) ||
      Array.from(el.attributes).some((a) => a.name !== 'filter' && /url\s*\(/i.test(a.value)) ||
      Array.from(el.style).some((key) => !['cursor', 'pointer-events'].includes(key)) ||
      el.hasAttribute('class')
    ) {
      throw new Error('Unsupported appearance');
    }

    const matrix = sceneMatrix(el, parent);

    if (el.localName === 'use') {
      const symbol = getRealSymbol(el);
      const sheets = symbol?.querySelectorAll('style');
      const hasDisplayStyle =
        symbol && sheets?.length === 1 && sheets[0].textContent?.trim() === symbolDisplayStyle(symbol).trim();

      if (
        !symbol ||
        symbol.localName !== 'symbol' ||
        (sheets?.length && !hasDisplayStyle) ||
        symbol.matches(protectedSelector) ||
        symbol.hasAttribute('viewBox') ||
        symbol.hasAttribute('transform') ||
        symbol.querySelector('use,image,text,' + protectedSelector) ||
        symbol.hasAttribute('class') ||
        symbol.hasAttribute('style')
      ) {
        throw new Error('Disassemble symbol first');
      }

      const wrapper = node('g');
      const group = node('g');

      copyPaint(el, wrapper);
      copyPaint(symbol, group);
      group.removeAttribute('id');
      wrapper.appendChild(group);
      matrix.translate(new paper.Point(number(el, 'x'), number(el, 'y')));
      for (const child of Array.from(symbol.children)) {
        if (child.matches('title,desc,defs')) continue;

        const expanded = await build(
          child as SVGElement,
          matrix,
          fullColor,
          layerColor,
          Boolean(hasDisplayStyle && symbol.getAttribute('data-fullcolor') !== '1'),
        );

        group.appendChild(expanded);
      }
      // Every instance gets its own editable objects. Allocate editor IDs at commit.
      for (const child of wrapper.querySelectorAll('[id]')) child.removeAttribute('id');

      return wrapper;
    }

    if (el.localName === 'g') {
      if (el.hasAttribute('stroke-dasharray')) throw new Error('Inherited dashes');

      const group = node('g');

      copyPaint(el, group, laserSymbolStyle);
      // A group stays a group. Its process and grouping metadata remain meaningful after its transform is baked.
      for (const attr of Array.from(el.attributes)) {
        if (
          attr.name.startsWith('data-') &&
          !['data-next-sibling', 'data-tempgroup', 'data-wireframe'].includes(attr.name)
        ) {
          group.setAttribute(attr.name, attr.value);
        }
      }
      for (const child of Array.from(el.children)) {
        if (child.localName === 'title') group.appendChild(child.cloneNode(true));
        else group.appendChild(await build(child as SVGElement, matrix, fullColor, layerColor, laserSymbolStyle));
      }

      return group;
    }

    if (el.localName === 'image') {
      const source = el.getAttribute('origImage');
      const display = el.getAttributeNS(NS.XLINK, 'href') || el.getAttribute('href') || source;
      const x = number(el, 'x');
      const y = number(el, 'y');
      const w = number(el, 'width');
      const h = number(el, 'height');
      const aspect = el.getAttribute('preserveAspectRatio') || 'xMidYMid meet';

      if (!source || !display || w <= 0 || h <= 0 || !['none', 'xMidYMid', 'xMidYMid meet'].includes(aspect)) {
        throw new Error('Unsupported image');
      }

      const corners = [
        [x, y],
        [x + w, y],
        [x, y + h],
        [x + w, y + h],
      ].map(([px, py]) => matrix.transform(new paper.Point(px, py)));

      corners.forEach((p) => include(p.x, p.y));

      const element = el.cloneNode(false) as SVGElement;

      element.removeAttribute('transform');
      element.removeAttribute('data-next-sibling');
      leaves.push({
        element,
        image: {
          aspect,
          corners: corners.slice(0, 3).map(({ x, y }) => ({ x, y })),
          display,
          filter: filter ?? undefined,
          fullColor,
          height: h,
          shading: el.getAttribute('data-shading') === 'true',
          source,
          threshold: Number(el.getAttribute('data-threshold') ?? 128),
          width: w,
        },
      });

      return element;
    }

    if (el.localName !== 'text' && !el.matches(dashShapes)) throw new Error('Unsupported leaf');

    const d = el.localName === 'text' ? await outlineText(el) : shapePath(el);
    const inScene = (path: string) =>
      new SVGPathData(path)
        .toAbs()
        .normalizeHVZ(false)
        .matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.tx, matrix.ty);
    const outline = inScene(d);
    const bounds = outline.getBounds();

    include(bounds.minX, bounds.minY);
    include(bounds.maxX, bounds.maxY);

    // Keep the continuous contour editable. Job export measures the pattern on the transformed path.
    const filled = el.getAttribute('fill');

    if (
      readPattern(el).length &&
      (fullColor ||
        (filled && !['#fff', '#ffffff', 'none'].includes(filled) && el.getAttribute('fill-opacity') !== '0'))
    ) {
      throw new Error('Filled dashed shape');
    }

    const element = node('path');

    copyPaint(el, element, laserSymbolStyle);
    leaves.push({ d: outline.encode(), element });

    return element;
  }

  const templates: SVGElement[] = [];

  for (const root of roots) {
    const layer = getObjectLayer(root)?.elem;

    if (
      layer?.matches(protectedSelector) ||
      layer?.getAttribute('display') === 'none' ||
      layer?.hasAttribute('transform') ||
      hasGroupEffect(temp ? layer : root.parentElement) ||
      root.parentElement?.closest('[transform], [filter]')
    ) {
      throw new Error('Transformed parent');
    }

    templates.push(
      await build(
        root,
        new paper.Matrix(),
        (layer?.getAttribute('data-fullcolor') ?? root.getAttribute('data-fullcolor')) === '1',
        layer?.getAttribute('data-color') ?? null,
      ),
    );
  }

  const box = { height: maxY - minY, width: maxX - minX, x: minX, y: minY };

  const span = Math.max(box.width, box.height);

  if (![box.width, box.height, box.x, box.y].every(Number.isFinite) || span < 1e-8) {
    throw new RangeError('Empty bounds');
  }

  // A horizontal or vertical cut still has a direction that can be sheared.
  // Separate its coincident controls around the line while keeping the same pivot.
  const thickness = Math.max(10, span / 5);

  if (box.width < 1e-8) {
    box.x -= thickness / 2;
    box.width = thickness;
  }

  if (box.height < 1e-8) {
    box.y -= thickness / 2;
    box.height = thickness;
  }

  for (const leaf of leaves) if (leaf.d !== undefined) leaf.segments = preparePath(leaf.d, box);

  return { box, leaves, roots, selected, templates };
}

export async function renderImages(
  scene: Scene,
  points: Point[],
  signal: AbortSignal,
  progress: (value: number) => void,
) {
  const results = new Map<Leaf, BitmapResult>();
  const images = scene.leaves.filter((leaf) => leaf.image);
  let pixels = 0;

  for (const [index, leaf] of images.entries()) {
    const result = await renderBitmap({ box: scene.box, image: leaf.image!, points }, signal, (p) =>
      progress((index * 100 + p) / images.length),
    );

    pixels += result.pixels;

    if (pixels > MAX_PIXELS * 2) throw new RangeError('Selection pixel budget');

    results.set(leaf, result);
  }

  return results;
}

export function bake(scene: Scene, field: Field, images: Map<Leaf, BitmapResult>) {
  for (const leaf of scene.leaves) {
    const el = leaf.element;

    if (leaf.segments) {
      el.setAttribute('d', mapPath(leaf.segments, field));
    } else {
      const result = images.get(leaf);

      if (!result) throw new Error('Missing image');

      for (const [attr, value] of Object.entries(result.box)) el.setAttribute(attr, String(value));
      el.setAttribute('origImage', result.source);
      el.setAttribute('preserveAspectRatio', 'none');
      el.removeAttribute('href');
      el.setAttributeNS(NS.XLINK, 'xlink:href', result.display);

      if (leaf.image!.fullColor) el.setAttribute('display-fullcolor', '1');
      else el.removeAttribute('display-fullcolor');
    }
  }
}
