import type { PreviewProgress } from '@core/app/actions/beambox/export/parserOperation';
import { preparationBudget } from '@core/app/actions/beambox/export/preparationScheduler';
import {
  fullColorModules,
  LayerModule,
  type LayerModuleType,
  printingModules,
  UVModules,
} from '@core/app/constants/layer-module/layer-modules';
import NS from '@core/app/constants/namespaces';
import { type EngraveDpiOption, getEngraveDpmm } from '@core/app/constants/resolutions';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { expandBitmapUses } from '@core/app/svgedit/bitmapInstances/scene';
import { pruneToCanvas } from '@core/app/svgedit/canvases/scope';
import { shapePath } from '@core/app/svgedit/dashes/geometry';
import { dashShapes } from '@core/app/svgedit/dashes/pattern';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import { prepareCutScene } from '@core/app/svgedit/prepareCutScene';
import { copyForBackgroundSave } from '@core/app/svgedit/selection/tempGroupFreeScene';
import { previewGlyphs } from '@core/app/svgedit/text/outlineGlyphs';
import { simulate, type SimulationLayer } from '@core/helpers/svg-preprocessing/client';
import { outlineText } from '@core/helpers/svg-preprocessing/text';
import { isSvgPreprocessingEnabled } from '@core/helpers/svgPreprocessingPreference';

import { printLayer } from './localPrint';

const unsupported = (): never => {
  throw new DOMException('Unsupported local path preview', 'NotSupportedError');
};
const positive = (value: number) => (Number.isFinite(value) && value > 0 ? value : unsupported());
const hidden = (item: Element) =>
  item.matches('[display="none"], [visibility="hidden"], [opacity="0"]') ||
  (item instanceof SVGElement && (item.style.display === 'none' || item.style.visibility === 'hidden'));

// Complex imported vectors have a cached bitmap symbol for fast canvas display.
// Resolve it before generating dashes, so each use of the vector gets its own calibrated pattern.
export function restoreSymbolReferences(scene: Element) {
  const origins = new Map(
    Array.from(
      scene.querySelectorAll('symbol[id][data-origin-symbol]'),
      (symbol) => ['#' + symbol.id, symbol.getAttribute('data-origin-symbol')] as const,
    ),
  );

  if (!origins.size) return;

  for (const use of scene.querySelectorAll('use')) {
    const xlink = use.getAttributeNS(NS.XLINK, 'href');
    const origin = origins.get(xlink || use.getAttribute('href') || '');

    if (!origin) continue;

    if (xlink) use.setAttributeNS(NS.XLINK, 'xlink:href', '#' + origin);

    if (!xlink || use.hasAttribute('href')) use.setAttribute('href', '#' + origin);
  }
}

// This simulation has no task file. One unsupported operation defers the whole job.
export interface LayerOptions {
  compensateInk?: boolean;
  customBacklash?: boolean;
  defaultDpi?: EngraveDpiOption;
  loopMm?: number;
  minSpeed?: number;
  model?: WorkAreaModel;
  oneWayPrint?: boolean;
  reverseY?: boolean;
  segment?: boolean;
  shrink?: boolean;
  speedLimit?: number;
  travel?: number;
}

const flag = (layer: Element, name: string) => ['1', 'true'].includes(layer.getAttribute(name) ?? '');

// Document-space previews use the normal feed profile from svg-laser-parser.ts
// and the fast-gradient line limits in Swiftray's HW_PROFILE.
const scanProfiles: Partial<Record<WorkAreaModel, { acceleration: number; pwmLimit: number }>> = {
  ado1: { acceleration: 3200, pwmLimit: 2150 },
  fbb1b: { acceleration: 4000, pwmLimit: 1500 },
  fbb1p: { acceleration: 4000, pwmLimit: 1500 },
  fbb2: { acceleration: 8000, pwmLimit: 2150 },
  fbm1: { acceleration: 4000, pwmLimit: 1500 },
  fbm2: { acceleration: 8000, pwmLimit: 0 },
  fhexa1: { acceleration: 7500, pwmLimit: 1875 },
  fhx2rf: { acceleration: 10000, pwmLimit: 7300 },
};

function engravingSettings(layer: Element, options: LayerOptions): NonNullable<SimulationLayer['engraving']> {
  const { model = 'fbm1' } = options;
  const profile = scanProfiles[model];
  const moduleId = Number(layer.getAttribute('data-module'));

  // These machines use the standard flat fast-gradient workspace. Special
  // hardware offsets, textures and automatic erosion need the full exporter.
  if (
    !profile ||
    (model === 'ado1' && moduleId !== LayerModule.LASER_10W_DIODE && moduleId !== LayerModule.LASER_20W_DIODE) ||
    (model === 'fbm2' && moduleId !== LayerModule.LASER_UNIVERSAL) ||
    options.shrink ||
    ['data-texture', 'data-highQuality', 'data-pass-through'].some((attr) => flag(layer, attr))
  ) {
    return unsupported();
  }

  const power = Number(layer.getAttribute('data-strength') ?? 100);
  const minimum = Number(layer.getAttribute('data-minPower') ?? 0);
  const useBacklash = options.customBacklash || flag(layer, 'data-backlashOverride');
  const requested = Number(layer.getAttribute('data-minPadding'));
  const hardwareMinimum =
    model === 'fbm2' ? 10 : model === 'ado1' ? (moduleId === LayerModule.LASER_10W_DIODE ? 15 : 25) : 0;

  return {
    acceleration: profile.acceleration,
    backlash: useBacklash ? Number(layer.getAttribute('data-backlash')) : 0,
    minimum: flag(layer, 'data-minPaddingOverride') ? requested : Math.max(hardwareMinimum, requested),
    oneWay: flag(layer, 'data-owe'),
    pwmLimit: profile.pwmLimit,
    pwmScale: power > minimum ? 1 - minimum / power : 1,
    reverseX: flag(layer, 'data-oweRev'),
    reverseY: Boolean(options.reverseY),
    segment: options.segment !== false,
  };
}

type NamedLayer = SimulationLayer & { color?: string; name: string };

export async function collectLayers(
  root: Element,
  signal: AbortSignal,
  options: LayerOptions = {},
): Promise<NamedLayer[]> {
  const layers: NamedLayer[] = [];
  const definitions = new Map(Array.from(root.querySelectorAll('[id]'), (elem) => [elem.id, elem]));
  let budget = 30000;
  let bytes = 0;
  const checkpoint = preparationBudget(signal);
  const encoder = new TextEncoder();

  let activeSvg: SVGSVGElement | undefined;

  async function copy(
    item: Element,
    parent: Element,
    depth = 0,
    wire = false,
    fill = 'none',
    rule = 'nonzero',
  ): Promise<void> {
    if (--budget < 0 || depth > 60) unsupported();

    if (budget % 64 === 0) await checkpoint();

    if (hidden(item) || item.matches('title,desc,defs,metadata,filter')) return;

    // Old Beam symbols include CSS for editor handles and wireframe colors.
    if (
      item.localName === 'style' &&
      item.textContent?.includes('*[data-color]') &&
      item.textContent.includes('vector-effect: non-scaling-stroke')
    ) {
      return;
    }

    if (item.localName === 'text') {
      const doc = document.implementation.createDocument(NS.SVG, 'svg', null);
      const text = doc.importNode(item, true);

      if (text.getAttribute('text-anchor') === 'undefined') text.removeAttribute('text-anchor');

      if (!text.hasAttribute('font-family') && text.getAttribute('font-postscript') === 'Arial-BoldMT') {
        text.setAttribute('font-family', 'Arial');
      }

      // A detached label has no external references. Legacy BVG files give
      // each span an editor ID, which the strict import outliner cannot keep.
      for (const span of text.querySelectorAll('tspan')) {
        span.removeAttribute('id');

        if (span.getAttribute('vector-effect') === 'non-scaling-stroke') span.removeAttribute('vector-effect');
      }
      doc.documentElement.append(text);
      await outlineText(doc, async () => undefined);

      if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');

      const path = doc.documentElement.firstElementChild;

      if (!path) return unsupported();

      return copy(path, parent, depth + 1, wire, fill, rule);
    }

    if (item.matches('[mask],[data-stl],[data-bitmap-instance]')) unsupported();

    const style = (item as SVGElement).style;

    if (style?.clipPath || style?.mask || style?.transform || style?.filter) unsupported();

    const filter = item.getAttribute('filter');

    if (filter && filter !== 'none' && !filter.startsWith('url(#filter#')) unsupported();

    if (style?.strokeDasharray && style.strokeDasharray !== 'none') unsupported();

    const transform = item.getAttribute('transform');
    const paint = style?.fill || item.getAttribute('fill') || fill;
    const outline = wire || item.getAttribute('data-wireframe') === 'true';
    const group = item.matches('g, use, symbol');
    const fillRule = style?.fillRule || item.getAttribute('fill-rule') || rule;
    const node = document.createElementNS(NS.SVG, group ? 'g' : item.localName === 'image' ? 'image' : 'path');

    const clip = item.getAttribute('clip-path');

    if (clip && clip !== 'none' && !(item.matches('g.layer') && clip === 'url(#scene_mask)')) {
      const id = /^url\(#([^)]+)\)$/.exec(clip)?.[1];
      const source = id && definitions.get(id);

      if (!source || source.localName !== 'clipPath' || source.children.length !== 1) return unsupported();

      const svg = activeSvg;

      if (!svg) return unsupported();

      if (!svg.getElementById(source.id)) {
        const defs = document.createElementNS(NS.SVG, 'defs');

        defs.append(source.cloneNode(true));
        svg.prepend(defs);
      }

      node.setAttribute('clip-path', clip);
    }

    if (transform) node.setAttribute('transform', transform);

    if (item.localName === 'use') {
      const href = item.getAttribute('href') || item.getAttributeNS(NS.XLINK, 'href');
      const ref = href?.startsWith('#') ? definitions.get(href.slice(1)) : undefined;

      if (!ref || ref.hasAttribute('viewBox')) return unsupported();

      const x = Number(item.getAttribute('x'));
      const y = Number(item.getAttribute('y'));

      if (!Number.isFinite(x + y)) unsupported();

      node.setAttribute('transform', (transform ?? '') + ' translate(' + x + ' ' + y + ')');
      await copy(ref, node, depth + 1, outline, paint, fillRule);
    } else if (group) {
      for (const child of item.children) await copy(child, node, depth + 1, outline, paint, fillRule);
    } else if (item.localName === 'image') {
      const href = item.getAttribute('href') || item.getAttributeNS(NS.XLINK, 'href');

      if (
        !href ||
        !/^data:image\/(?:png|jpeg);base64,/i.test(href) ||
        flag(item, 'data-fullcolor') ||
        flag(item, 'data-pass-through')
      ) {
        return unsupported();
      }

      bytes += href.length;

      if (bytes > 8 * 1024 * 1024) unsupported();

      node.setAttribute('href', href);
      node.setAttribute('preserveAspectRatio', item.getAttribute('preserveAspectRatio') || 'none');
      for (const name of ['x', 'y', 'width', 'height', 'data-shading', 'data-threshold', 'data-pwm']) {
        const value = item.getAttribute(name);

        if (value !== null) node.setAttribute(name, value);
      }
    } else {
      if (!item.matches(dashShapes) || item.matches('[stroke-dasharray]:not([stroke-dasharray="none"])')) unsupported();

      const filled =
        !outline &&
        item.localName !== 'line' &&
        paint !== 'none' &&
        Number(style?.fillOpacity || item.getAttribute('fill-opacity') || '1') > 0;

      if (filled) {
        if (/url\(|^transparent$/i.test(paint)) unsupported();

        // Swiftray processes a filled shape once, even when the editor also shows a stroke.
        node.setAttribute('fill', 'black');
        node.setAttribute('fill-rule', fillRule);
      } else if (!outline && (style?.stroke || item.getAttribute('stroke')) === 'none') {
        unsupported();
      }

      const path = shapePath(item);

      if (!path) unsupported();

      bytes += path.length;

      if (bytes > 8 * 1024 * 1024) unsupported();

      node.setAttribute('d', path);
    }

    parent.append(node);
  }

  // The native exporter visits the uppermost visible layer first.
  for (const layer of Array.from(root.children).reverse()) {
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');

    if (layer.matches('defs,metadata,title,desc,filter,style')) continue;

    if (!layer.matches('g.layer')) unsupported();

    const repeat = Number(layer.getAttribute('data-repeat') ?? 1);

    if (repeat === 0 || hidden(layer) || layer.matches('[data-ref="1"],[data-ref="true"]')) continue;

    if (!Number.isInteger(repeat) || repeat < 1 || repeat > 1000) unsupported();

    const moduleId = Number(layer.getAttribute('data-module')) as LayerModuleType;

    const color = layer.getAttribute('data-color') ?? undefined;
    const name = toDisplayLayerName(layer.querySelector(':scope > title')?.textContent ?? '');

    if (printingModules.has(moduleId)) {
      const print = printLayer(root, layer, options, repeat);

      bytes += print.xml.byteLength;

      if (bytes > 24 * 1024 * 1024) unsupported();

      layers.push({ ...print, color, name });
      await checkpoint();
      continue;
    }

    if (fullColorModules.has(moduleId) || UVModules.has(moduleId) || layer.matches('[data-fullcolor="1"]')) {
      unsupported();
    }

    const svg = document.createElementNS(NS.SVG, 'svg');

    activeSvg = svg;
    svg.setAttribute('viewBox', root.getAttribute('viewBox') ?? '0 0 6000 3750');
    await copy(layer, svg);

    if (!svg.querySelector('g path, g image')) continue;

    const speed = Math.max(options.minSpeed ?? 0, positive(Number(layer.getAttribute('data-speed') ?? 20)));
    // Swiftray's default path travel rate is 7500 mm/min. Layer overrides are mm/s.
    const travel = positive(options.travel || Number(layer.getAttribute('data-travelSpeed')) || 7500 / 60);
    const dpi = (layer.getAttribute('data-dpi') || options.defaultDpi || 'medium') as EngraveDpiOption;
    const dpmm = getEngraveDpmm(dpi, options.model ?? 'fbm1');
    const xml = encoder.encode(new XMLSerializer().serializeToString(svg)).buffer;

    const engraving = svg.querySelector('g path[fill],g image') ? engravingSettings(layer, options) : undefined;

    layers.push({
      color,
      dpmm,
      engraving,
      loopMm: options.loopMm,
      name,
      repeat,
      speed,
      speedLimit: options.speedLimit,
      travel,
      xml,
    });

    await checkpoint();
  }

  if (!layers.length) unsupported();

  return layers;
}

// Detached SVG text has neither rendered glyph positions nor a usable textPath
// reference. Measure on the live canvas, then replace only the job copy, before
// kerf and dash expansion. Parent transforms still belong to their original groups.
async function outlineLabels(root: Element, scene: Element, signal: AbortSignal) {
  for (const text of scene.querySelectorAll<SVGTextElement>('g.layer text[id]')) {
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');

    const layer = text.closest('g.layer');
    const moduleId = Number(layer?.getAttribute('data-module')) as LayerModuleType;

    if (
      !layer ||
      fullColorModules.has(moduleId) ||
      UVModules.has(moduleId) ||
      text.closest(
        'defs, symbol, [display="none"], [visibility="hidden"], [opacity="0"], [data-ref="1"], [data-repeat="0"]',
      )
    ) {
      continue;
    }

    const live = root.ownerDocument.getElementById(text.id);

    if (!live || !root.contains(live) || live.localName !== 'text' || !(live instanceof SVGElement)) continue;

    const path = document.createElementNS(NS.SVG, 'path');

    try {
      path.setAttribute('d', await previewGlyphs(live, signal));
    } catch (error) {
      // Keep legacy BVG labels on the standalone outliner when no exact
      // registered face is available. Never flatten a curved label to a line.
      if (
        signal.aborted ||
        (error instanceof DOMException && error.name === 'AbortError') ||
        text.querySelector('textPath')
      ) {
        throw error;
      }

      continue;
    }

    for (const attr of text.attributes) {
      if (!['d', 'dx', 'dy', 'lengthAdjust', 'rotate', 'textLength', 'x', 'y'].includes(attr.name)) {
        path.setAttributeNS(attr.namespaceURI, attr.name, attr.value);
      }
    }
    text.replaceWith(path);
  }
}

export async function vectorSimulation(
  signal: AbortSignal,
  workarea?: string,
  options: LayerOptions = {},
  onProgress?: PreviewProgress,
) {
  const root = document.getElementById('svgcontent');

  if (!root || !isSvgPreprocessingEnabled()) return unsupported();

  const checkpoint = preparationBudget(signal);

  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');

  const copy = copyForBackgroundSave(
    root,
    layerManager.getCurrentLayerName() ?? '',
    document.querySelector('#svg_defs defs') ?? undefined,
  );

  await checkpoint();
  pruneToCanvas(copy);
  restoreSymbolReferences(copy);

  if (copy.querySelector('use[data-bitmap="1"]')) expandBitmapUses(copy, true);

  await checkpoint();
  await outlineLabels(root, copy, signal);
  await checkpoint();

  const scene = await prepareCutScene(copy, undefined, workarea, 0, signal);

  await checkpoint();

  const layers = await collectLayers(scene, signal, options);

  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');

  onProgress?.('plan');

  const result = await simulate(
    layers,
    useGlobalPreferenceStore.getState().use_ga_reorder,
    signal,
    onProgress && ((percentage) => onProgress('plan', percentage)),
  );

  if (result.ok === false) {
    if (result.fatal) throw new Error(result.reason);

    return unsupported();
  }

  // A layer clipped completely outside the bed emits no moves. Keep the planner's source indices.
  const layerEnds = result.layerEnds?.map(({ end, index }) => {
    const { color, name } = layers[index];

    return { color, end, name };
  });

  return { blob: new Blob([result.records]), layerEnds };
}
