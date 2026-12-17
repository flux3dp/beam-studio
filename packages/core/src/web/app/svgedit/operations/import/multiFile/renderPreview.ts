import { dpmm } from '@core/app/actions/beambox/constant';
import { layerColorPalette } from '@core/app/constants/layerColorPalette';
import NS from '@core/app/constants/namespaces';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { BITMAP_USE, href, setHref } from '@core/app/svgedit/bitmapInstances/model';
import normalizeLayerColor from '@core/helpers/color/normalizeLayerColor';
import updateLayerColorFilter from '@core/helpers/color/updateLayerColorFilter';
import { restoreOriginalSymbol } from '@core/helpers/image/originalColors';

import { stripActivity } from '../vectorImport/staticArtwork';

import { artworkOf } from './beamArtwork';
import { planBeamLayers } from './beamLayers';
import type { Design } from './install';
import type { DesignGeometry, DesignPlacement } from './layout';
import { placementMatrix } from './placementMatrix';
import type { MultiFileOptions } from './types';

const raster = /^data:image\/(?:png|jpe?g|gif|webp|bmp|avif);base64,/i;
const unsafeStyle = (css: string) => /[@\\]|\/\*|image-set\(|url\s*\((?!\s*['"]?#)/i.test(css);

// An SVG loaded in <img> cannot follow the editor's blob URLs. Use the source vector
// symbol in place of the cached display bitmap, and only carry self-contained pixels.
function prepareAssets(doc: Document) {
  stripActivity(doc);
  for (const node of doc.querySelectorAll('foreignObject')) node.remove();
  for (const use of doc.querySelectorAll('use')) restoreOriginalSymbol(use);

  for (const symbol of doc.querySelectorAll('symbol[data-origin-symbol]')) {
    if (doc.getElementById(symbol.getAttribute('data-origin-symbol')!)?.localName === 'symbol') symbol.remove();
  }

  for (const node of doc.querySelectorAll('*')) {
    if (node.localName === 'style' && unsafeStyle(node.textContent ?? '')) node.remove();

    if (node.localName === 'image') {
      const original = node.getAttribute('origImage');

      if (!raster.test(href(node)) && original && raster.test(original)) setHref(node, original);

      node.removeAttribute('origImage');
    }

    for (const attr of Array.from(node.attributes)) {
      if (attr.localName === 'href') {
        if (!attr.value.startsWith('#') && !(node.localName === 'image' && raster.test(attr.value))) {
          node.removeAttributeNode(attr);
        }
      } else if (attr.name === 'xml:base' || attr.localName === 'src' || unsafeStyle(attr.value)) {
        node.removeAttributeNode(attr);
      }
    }
  }
}

// currentColor follows the destination layer through <use>, including when one
// definition is placed on several differently coloured layers.
function tintVectors(root: SVGElement, seen: Set<Element>) {
  if (seen.has(root)) return;

  seen.add(root);

  const children = root.querySelectorAll<SVGElement>(
    'g,svg,rect,path,line,polygon,polyline,ellipse,circle,text,tspan,use',
  );

  for (const node of [root, ...children]) {
    // The editor renders laser outlines at screen width, independent of the sheet scale.
    if (node.hasAttribute('stroke-width')) node.removeAttribute('stroke-width');

    if (node.style.strokeWidth) node.style.removeProperty('stroke-width');

    for (const key of ['stroke', 'fill'] as const) {
      const inline = node.style.getPropertyValue(key);
      const paint = inline || node.getAttribute(key);

      if (!paint || /^(none|transparent|inherit)$/i.test(paint)) continue;

      const value = key === 'fill' && /^#(?:fff|ffffff)$/i.test(paint) ? 'none' : 'currentColor';

      if (inline) node.style.setProperty(key, value);
      else node.setAttribute(key, value);
    }

    if (node.localName === 'use' && href(node).startsWith('#')) {
      const target = node.ownerDocument.getElementById(href(node).slice(1));

      if (target instanceof SVGElement) tintVectors(target, seen);
    }
  }
}

function paintLayer(group: SVGGElement, first: SVGGElement, index: number, seen: Set<Element>) {
  const opacity = first.getAttribute('opacity');

  if (opacity) group.setAttribute('opacity', opacity);

  if (first.getAttribute('data-fullcolor') === '1') return;

  const color = useGlobalPreferenceStore.getState().use_layer_color
    ? (normalizeLayerColor(first.getAttribute('data-color')) ?? layerColorPalette[0].hex)
    : '#000';

  group.setAttribute('color', color);
  group.setAttribute('fill', 'currentColor');
  tintVectors(group, seen);

  const images = group.querySelectorAll(`image, ${BITMAP_USE}`);

  if (images.length) {
    group.setAttribute('data-color', color);
    updateLayerColorFilter(group);

    const filter = group.querySelector(':scope > filter')!;

    filter.id = 'preview-tint-' + index;
    for (const image of images) image.setAttribute('filter', `url(#${filter.id})`);
  }
}

/** Build a detached, single-sheet copy. The staged DOM is reused on every edit and on commit. */
export function renderPreview(
  designs: Design[],
  geometry: DesignGeometry[],
  page: DesignPlacement[],
  options: MultiFileOptions,
): Blob {
  const doc = document.implementation.createDocument(NS.SVG, 'svg');
  const root = doc.documentElement;
  const defs = doc.createElementNS(NS.SVG, 'defs');
  const width = options.width * dpmm;
  const height = options.height * dpmm;

  root.setAttributeNS(NS.XMLNS, 'xmlns:xlink', NS.XLINK);
  root.setAttribute('width', String(width));
  root.setAttribute('height', String(height));
  root.setAttribute('viewBox', `0 0 ${width} ${height}`);
  root.append(defs);

  // As in installDesigns, name and colour votes span the whole selection only in auto mode.
  const separate = options.mode === 'separate';
  const sources = separate ? page.map(({ index }) => designs[index]) : designs;
  const layers = (beam: boolean) =>
    sources
      .filter((design) => design.beam === beam)
      .flatMap(({ source }) => source.layers)
      .filter((layer) => artworkOf(layer).length);
  const plan = new Map([
    ...planBeamLayers(layers(true), separate ? 'name' : options.mergeBy),
    ...planBeamLayers(layers(false), 'name'),
  ]);
  const groups = new Map<SVGGElement, SVGGElement>();

  for (const placement of [...page].sort((a, b) => a.index - b.index)) {
    const { index } = placement;
    const { source } = designs[index];
    const matrix = separate ? null : placementMatrix(geometry[index], placement);

    for (const def of source.defs) defs.append(doc.importNode(def, true));
    for (const layer of source.layers) {
      const target = plan.get(layer);

      if (!target || target.first.getAttribute('display') === 'none') continue;

      let group = groups.get(target.first);

      if (!group) {
        group = doc.createElementNS(NS.SVG, 'g');

        const title = doc.createElementNS(NS.SVG, 'title');

        title.textContent = target.name;
        group.append(title);
        root.append(group);
        groups.set(target.first, group);
      }

      const copy = doc.createElementNS(NS.SVG, 'g');

      if (matrix) {
        const { a, b, c, d, e, f } = matrix;

        copy.setAttribute('transform', `matrix(${[a, b, c, d, e, f].join(' ')})`);
      }

      for (const node of artworkOf(layer)) copy.append(doc.importNode(node, true));
      group.append(copy);
    }
  }

  prepareAssets(doc);

  const seen = new Set<Element>();

  let index = 0;

  for (const [first, group] of groups) paintLayer(group, first, index++, seen);

  const style = doc.createElementNS(NS.SVG, 'style');

  style.textContent =
    'path,rect,line,polygon,polyline,ellipse,circle,text {vector-effect:non-scaling-stroke!important}';
  root.append(style);

  return new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml' });
}
