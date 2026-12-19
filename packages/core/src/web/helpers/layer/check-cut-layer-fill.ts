import alertCaller from '@core/app/actions/alert-caller';
import alertConstants from '@core/app/constants/alert-constants';
import { beamGoPresetNames } from '@core/app/constants/beamgo-presets';
import { CanvasElements } from '@core/app/constants/canvasElements';
import { presetMappings } from '@core/app/constants/material-catalog/mapping';
import { presetNames } from '@core/app/constants/presetNames';
import { isCommonLineLayer, isLaserOutputLayer } from '@core/app/svgedit/commonLine/eligibility';
import alertConfig from '@core/helpers/api/alert-config';
import i18n from '@core/helpers/i18n';
import { getData } from '@core/helpers/layer/layer-config-helper';
import getRealSymbol from '@core/helpers/symbol-helper/getRealSymbol';

// default presets are stored by key and presetNames records what each one does (presetMappings for
// the keys only the Material Browser has); custom presets are stored by name and are in neither,
// so a custom "my_cutting" does not match
export const isCutPreset = (configName?: string): boolean => {
  if (!configName) return false;

  // BeamGo presets are named in their own table, with a mode instead of a preset kind
  if (beamGoPresetNames[configName]) return beamGoPresetNames[configName].mode === 'cut';

  const preset = presetNames[configName]?.preset ?? presetMappings[configName]?.nameKey;

  return preset === 'cutting' || preset === 'kiss_cut';
};

// symbol content keeps the imported tags, so circle / polyline appear there though never on canvas
const shapeSelector = [...CanvasElements.fillableElems, 'circle', 'polyline'].join(', ');

// computed style sees class rules (Illustrator's .cls-1{fill:none}), inline style and inherited fill;
// the attribute fallback covers environments that don't map presentation attributes (jsdom)
export const isFilled = (elem: Element, style = getComputedStyle(elem)): boolean => {
  const fill = style.fill || elem.getAttribute('fill') || 'black';
  const fillOpacity = style.fillOpacity || elem.getAttribute('fill-opacity');

  if (fill === 'none' || Number.parseFloat(fillOpacity ?? '1') === 0) return false;

  // same as Swiftray (mysvg-functions.h): alpha 0 or near-white (qGray > 248) is not engraved;
  // fluxsvg skips #fff / #ffffff. Gradients (url(...)) count as filled in both
  if (fill.startsWith('color(srgb ')) {
    const [red, green, blue, alpha = 1] = fill
      .slice(11, -1)
      .split(/[\s/]+/)
      .map(Number);

    return alpha !== 0 && ((red * 11 + green * 16 + blue * 5) * 255) / 32 <= 248;
  }

  const [r, g, b, a = 1] = fill.match(/[\d.]+/g)?.map(Number) ?? [];

  if (!fill.startsWith('rgb') || r === undefined) return !/^(#fff|#ffffff|white)$/i.test(fill);

  return a !== 0 && (r * 11 + g * 16 + b * 5) / 32 <= 248;
};

// SVG implicitly closes an open polygon for filling. A single straight
// segment still has zero area. Only inspect short candidates for this case.
function singleLine(elem: Element) {
  const inline = elem.hasAttribute('style') && (elem as SVGElement).style.getPropertyValue('d');
  const d = inline ? /^path\(\s*["'](.+)["']\s*\)$/.exec(inline)?.[1] : elem.getAttribute('d');

  if (!d || d.length > 256 || !/^\s*m/i.test(d) || /[acqst]/i.test(d)) return false;

  const coordinates = d.match(/[+-]?(?:\d*\.?\d+)(?:e[+-]?\d+)?/gi);

  return (coordinates?.length ?? 0) <= (/[hv]/i.test(d) ? 3 : 4);
}

const doesElemContainFill = (elem: Element, visited: Set<Element>): boolean => {
  const tag = elem.localName;

  if (tag === 'line' || tag === 'title' || tag === 'desc' || tag === 'metadata' || tag === 'style') return false;

  const style = getComputedStyle(elem);

  if (
    (style.display || elem.getAttribute('display')) === 'none' ||
    zero(style.opacity || elem.getAttribute('opacity'))
  ) {
    return false;
  }

  if (tag === 'use') {
    if (elem.getAttribute('data-wireframe') === 'true') return false;

    const target = getRealSymbol(elem);

    if (!target || visited.has(target) || target.getAttribute('data-wireframe') === 'true') return false;

    visited.add(target);

    return doesElemContainFill(target, visited);
  }

  const visible = !['collapse', 'hidden'].includes(style.visibility || elem.getAttribute('visibility') || '');

  if (tag === 'image') return visible;

  if (tag === 'text' || tag === 'tspan' || tag === 'textPath') {
    if (
      visible &&
      isFilled(elem, style) &&
      Array.from(elem.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())
    ) {
      return true;
    }
  } else if (elem.matches(shapeSelector)) {
    return visible && isFilled(elem, style) && (tag !== 'path' || !singleLine(elem));
  }

  for (const child of elem.children) {
    if (!definitions.has(child.localName) && doesElemContainFill(child, visited)) return true;
  }

  return false;
};

export const doesLayerContainFill = (layer: Element): boolean => {
  const visited = new Set<Element>();

  if (doesElemContainFill(layer, visited)) return true;

  const name = layer.querySelector(':scope > title')?.textContent;
  const selected = name && layer.parentElement?.querySelector(':scope > [data-tempgroup="true"]');

  if (!selected) return false;

  for (const child of selected.children) {
    if (child.getAttribute('data-original-layer') === name && doesElemContainFill(child, visited)) return true;
  }

  return false;
};

export const hasCutLayerWithFill = (layers: Element[]): boolean =>
  layers.some((layer) => isCutPreset(getData(layer, 'configName')) && doesLayerContainFill(layer));

const definitions = new Set(['clipPath', 'defs', 'marker', 'mask', 'pattern', 'symbol']);
const zero = (value: null | string) => Number.parseFloat(value ?? '') === 0;

// A move-only path or a degenerate primitive cannot supply the missing cut. Measure
// only until the first usable stroke. Text is outlined later and has no geometry API.
const hasLength = (elem: Element): boolean => {
  const shape = elem as SVGGeometryElement;

  if (!shape.getTotalLength) return true;

  try {
    return shape.getTotalLength() > 0;
  } catch {
    // A definition in a detached SVG may not be measurable in this browser.
    return true;
  }
};

// Inspect the editable scene, including the original content behind bitmap preview symbols.
// The same symbol can occur in wireframe and normal mode. Never treat a clip outline as a cut.
const inspectCutLayer = (layer: Element) => {
  const visited = new Set<Element>();
  const outlined = new Set<Element>();
  const pending = [{ elem: layer, wireframe: false }];
  let fill = false;
  let stroke = false;

  while (pending.length && !(fill && stroke)) {
    const { elem, wireframe } = pending.pop()!;
    const tag = elem.localName;
    const style = getComputedStyle(elem);

    if (
      (style.display || elem.getAttribute('display')) === 'none' ||
      ['collapse', 'hidden'].includes(style.visibility) ||
      ['collapse', 'hidden'].includes(elem.getAttribute('visibility') ?? '') ||
      zero(style.opacity || elem.getAttribute('opacity'))
    ) {
      continue;
    }

    if (tag === 'use') {
      const target = getRealSymbol(elem);

      if (!target) continue;

      const outline =
        wireframe || elem.getAttribute('data-wireframe') === 'true' || target.getAttribute('data-wireframe') === 'true';
      const seen = outline ? outlined : visited;

      if (seen.has(target)) continue;

      seen.add(target);
      pending.push({ elem: target, wireframe: outline });
    } else if (tag === 'image') {
      fill = true;
    } else if (tag === 'line' || elem.matches(shapeSelector)) {
      if ((tag === 'path' && !elem.getAttribute('d')?.trim()) || (tag === 'text' && !elem.textContent?.trim())) {
        continue;
      }

      if (wireframe) {
        stroke ||= hasLength(elem);
      } else if (tag !== 'line' && isFilled(elem, style)) {
        fill = true;
      } else {
        const paint = style.stroke || elem.getAttribute('stroke');

        if (
          paint &&
          paint !== 'none' &&
          paint !== 'transparent' &&
          !/^rgba\(.+,\s*0\)$/.test(paint) &&
          !zero(style.strokeWidth || elem.getAttribute('stroke-width')) &&
          !zero(style.strokeOpacity || elem.getAttribute('stroke-opacity'))
        ) {
          stroke ||= hasLength(elem);
        }
      }
    } else {
      for (const child of elem.children) {
        if (!definitions.has(child.localName)) pending.push({ elem: child, wireframe });
      }
    }
  }

  return { fill, stroke };
};

export const getCutLayerWarnings = (layers: Element[]) => {
  const missingVectors: Element[] = [];
  let mixed = false;

  for (const layer of layers) {
    const preset = isCutPreset(getData(layer, 'configName'));

    if (!(preset ? isLaserOutputLayer(layer) : isCommonLineLayer(layer))) continue;

    const { fill, stroke } = inspectCutLayer(layer);

    if (fill && !stroke) missingVectors.push(layer);
    else if (fill && preset) mixed = true;
  }

  return { missingVectors, mixed };
};

export const showCutLayerFillAlert = (): Promise<void> =>
  new Promise((resolve) => {
    if (alertConfig.read('skip-cut-layer-fill-warning')) {
      resolve();

      return;
    }

    alertCaller.popUp({
      callbacks: () => resolve(),
      checkbox: {
        callbacks: () => {
          alertConfig.write('skip-cut-layer-fill-warning', true);
          resolve();
        },
        text: i18n.lang.alert.dont_show_again,
      },
      id: 'cut-layer-fill-warning',
      message: i18n.lang.beambox.popup.cut_layer_contains_fill,
      // Esc closes through onClose only; closing is a dismiss, so the job continues
      onClose: () => resolve(),
      type: alertConstants.SHOW_POPUP_WARNING,
    });
  });
