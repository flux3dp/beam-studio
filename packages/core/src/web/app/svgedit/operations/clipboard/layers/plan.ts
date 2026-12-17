import { sprintf } from 'sprintf-js';

import NS from '@core/app/constants/namespaces';
import { defaultEngraveDpiOptions } from '@core/app/constants/resolutions';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { canSwitchCanvas } from '@core/app/svgedit/canvases/canvasManager';
import { CANVAS_ID_ATTR } from '@core/app/svgedit/canvases/constants';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { LAYER_VERBAL_NAME_ATTR, normalizeDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import { getBundledFont } from '@core/helpers/fonts/bundledFonts';
import fontHelper from '@core/helpers/fonts/fontHelper';
import getCopyName from '@core/helpers/getCopyName';
import i18n from '@core/helpers/i18n';
import { attributeMap, booleanConfig, initLayerConfig } from '@core/helpers/layer/layer-config-helper';

import type { CopiedLayer, LayerCopy } from './capture';
import { standardMode } from './capture';

export interface PastePlan {
  destination: string;
  layers: Array<CopiedLayer & { target: string }>;
  overlap: boolean;
  source: string;
}

export const allocateNames = (names: string[], taken: string[], canvas: string): string[] => {
  const occupied = new Set(taken);
  const normalized = names.map((name) => normalizeDisplayLayerName(name, canvas));
  // A collision must not steal another source layer's available name.
  const reserved = new Set([...occupied, ...normalized]);

  return normalized.map((name) => {
    const result = occupied.has(name) ? getCopyName(name, (value) => reserved.has(value)) : name;

    occupied.add(result);
    reserved.add(result);

    return result;
  });
};

const ordinaryAttributes = new Set([
  'class',
  'data-lock',
  'display',
  'id',
  'opacity',
  'style',
  CANVAS_ID_ATTR,
  LAYER_VERBAL_NAME_ATTR,
  attributeMap.color,
  attributeMap.configName,
  attributeMap.dpi,
  attributeMap.materialId,
  attributeMap.power,
  attributeMap.presetId,
  attributeMap.repeat,
  attributeMap.speed,
]);

const flags = new Set(booleanConfig.map((key) => attributeMap[key]));

const compatibleLayer = ({ color, group, settings }: CopiedLayer, defaults: SVGGElement): boolean => {
  const { dpi, power, repeat, speed } = settings;
  const area = getWorkarea('fbm1');

  if (
    !/^#[\da-f]{6}$/i.test(color) ||
    !(power >= 0 && power <= 100) ||
    !(speed >= area.minSpeed && speed <= area.maxSpeed) ||
    !Number.isInteger(repeat) ||
    repeat < 0 ||
    repeat > (area.maxRepeat ?? 100) ||
    !(area.engraveDpiOptions ?? defaultEngraveDpiOptions).includes(dpi) ||
    Number(group.getAttribute('opacity') ?? '1') !== 1 ||
    Array.from(group.style).some((key) => key !== 'pointer-events' && key !== 'cursor') ||
    booleanConfig.some(
      (key) => defaults.getAttribute(attributeMap[key]) === '1' && !group.hasAttribute(attributeMap[key]),
    )
  ) {
    return false;
  }

  // Only standard settings may be omitted on the new layer. Reject foreign attributes too.
  return Array.from(group.attributes).every(({ name, value }) => {
    if (ordinaryAttributes.has(name)) return true;

    const expected = defaults.getAttribute(name);

    return value === expected || (expected === null && flags.has(name) && value === '0');
  });
};

const fontAvailable = (element: SVGElement): boolean => {
  const span = element.querySelector('tspan');
  const postscriptName = span?.getAttribute('font-postscript') || element.getAttribute('font-postscript');
  const fontValue = (key: string) =>
    span?.style.getPropertyValue(key) ||
    span?.getAttribute(key) ||
    element.style.getPropertyValue(key) ||
    element.getAttribute(key);
  const family = fontValue('font-family');

  if (!family || !postscriptName) return false;

  const font = getBundledFont(postscriptName) ?? fontHelper.findFont({ postscriptName });
  const name = family.replace(/^(['"])(.*)\1$/, '$2');
  const weight = fontValue('font-weight') || 'normal';
  const style = fontValue('font-style') || 'normal';

  // Check the actual glyphs and face. A family may have independently loaded Unicode ranges.
  if (font?.postscriptName !== postscriptName || font.family !== name) return false;

  try {
    return document.fonts.check(`${style} ${weight} 1em ${JSON.stringify(name)}`, element.textContent ?? '');
  } catch {
    return false;
  }
};

export const planPaste = (copy: LayerCopy): PastePlan | string => {
  const t = i18n.lang.paste_layers;
  const { activeCanvasId, canvases } = useCanvasesStore.getState();
  const source = canvases.find(({ id }) => id === copy.sourceId);
  const destination = canvases.find(({ id }) => id === activeCanvasId);
  const current = layerManager.getCurrentLayer();

  if (!source || !destination || source === destination) return t.changed;

  if (!copy.standard || !standardMode()) return t.mode;

  const target = current?.getGroup();

  if (
    !canSwitchCanvas() ||
    !current?.isVisible() ||
    !target ||
    target.matches('[data-lock="true"], .lock, [visibility="hidden"], [visibility="collapse"]') ||
    target.style.display === 'none' ||
    ['collapse', 'hidden'].includes(target.style.visibility)
  ) {
    return t.target;
  }

  if (copy.unsupported || !copy.layers.length) return sprintf(t.unsupported, copy.unsupported);

  const defaults = document.createElementNS(NS.SVG, 'g');

  initLayerConfig(defaults);

  const advanced = copy.layers.filter((layer) => !compatibleLayer(layer, defaults));

  if (advanced.length) return sprintf(t.advanced, advanced.length);

  const { pxHeight, pxWidth } = getWorkarea('fbm1');

  for (const { items } of copy.layers) {
    for (const {
      bounds: { height, width, x, y },
      element,
    } of items) {
      const text = element.tagName === 'text';
      const label =
        element.getAttribute('data-object-name') ||
        (text ? element.textContent : i18n.lang.beambox.left_panel.label.rect);

      if (text && !fontAvailable(element)) return sprintf(t.font, label);

      if (!(width > 0 && height > 0 && x >= 0 && y >= 0 && x + width <= pxWidth && y + height <= pxHeight)) {
        return sprintf(t.bounds, label);
      }
    }
  }

  const names = allocateNames(
    copy.layers.map(({ name }) => name),
    layerManager.getCanvasDisplayNames(),
    activeCanvasId,
  );
  const overlap =
    layerManager.getAllLayers().some((layer) => layer.getGroup().querySelector(':scope > :not(title, filter, defs)')) ||
    Boolean(document.querySelector('#svgcontent > [data-tempgroup]'));

  return {
    destination: destination.name,
    layers: copy.layers.map((layer, index) => ({ ...layer, target: names[index] })),
    overlap,
    source: source.name,
  };
};
