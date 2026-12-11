import { laserModules } from '@core/app/constants/layer-module/layer-modules';
import type { LayerColorKey } from '@core/app/constants/layerColorPalette';
import {
  getLayerPaletteColor,
  getLayerPaletteSlot,
  layerColorPalette,
  normalizeLayerColor,
} from '@core/app/constants/layerColorPalette';
import type { Layer } from '@core/app/svgedit/layer/layer';
import { getData } from '@core/helpers/layer/layer-config-helper';

/** A layer as the colour bar sees it. */
export interface BarLayer {
  /** upper-case #RRGGBB */
  color: string;
  locked: boolean;
  name: string;
  visible: boolean;
}

/**
 * What a click on a swatch reaches: a layer objects can be moved to, a layer that is locked or
 * hidden (it can become the current layer, objects cannot be moved to it), or no layer yet.
 */
export type SwatchTarget = { name: string; type: 'blocked' | 'layer' } | { type: 'new' };

export interface Swatch {
  /** upper-case #RRGGBB */
  color: string;
  /** the current layer has this colour */
  current: boolean;
  /** name of the palette colour; null for a colour of the document that is not in the palette */
  key: LayerColorKey | null;
  /** the laser layers with this colour, bottom to top */
  layers: string[];
  /** 1-20, the colour's place in the palette; null for a colour that is not in the palette */
  number: null | number;
  target: SwatchTarget;
}

/**
 * Whether the bar works with this layer: a laser layer that is not full colour. On printing, UV-ink
 * and full-colour layers the colour does not identify the layer, so the bar leaves them alone.
 */
export const isBarLayer = (group: Element): boolean => {
  const layerModule = getData(group, 'module');

  return layerModule !== undefined && laserModules.has(layerModule) && !getData(group, 'fullcolor');
};

/** The layers the bar works with (see isBarLayer), bottom to top. */
export const getBarLayers = (layers: Layer[]): BarLayer[] =>
  layers.flatMap((layer) => {
    const group = layer.getGroup();

    if (!isBarLayer(group)) return [];

    return [
      {
        color: normalizeLayerColor(getData(group, 'color') ?? '#333333'),
        locked: group.getAttribute('data-lock') === 'true',
        name: layer.getName(),
        visible: layer.isVisible(),
      },
    ];
  });

/** The current layer if it is in the list, else the top-most one. */
const pick = (layers: BarLayer[], currentLayerName: null | string): BarLayer | undefined =>
  layers.find((layer) => layer.name === currentLayerName) ?? layers.at(-1);

const pickTarget = (matches: BarLayer[], currentLayerName: null | string): SwatchTarget => {
  const usable = pick(
    matches.filter((layer) => !layer.locked && layer.visible),
    currentLayerName,
  );

  if (usable) return { name: usable.name, type: 'layer' };

  const blocked = pick(matches, currentLayerName);

  return blocked ? { name: blocked.name, type: 'blocked' } : { type: 'new' };
};

/** The pill addresses exact document paint. A popover slot can reach either generation. */
export const resolveTarget = (
  color: string,
  layers: BarLayer[],
  currentLayerName: null | string,
  match: 'paint' | 'slot' = 'slot',
): SwatchTarget => {
  if (match === 'paint') {
    const paint = normalizeLayerColor(color);
    const exact = layers.filter((layer) => layer.color === paint);

    if (exact.length) return pickTarget(exact, currentLayerName);
    // The painted layer can disappear between rendering and clicking. Recheck its slot before creating one.
  }

  const slotColor = getLayerPaletteColor(color);

  return pickTarget(
    layers.filter((layer) => getLayerPaletteColor(layer.color) === slotColor),
    currentLayerName,
  );
};

const groupLayers = (layers: BarLayer[], keyOf: (paint: string) => string) => {
  const groups = new Map<string, BarLayer[]>();

  for (const layer of layers) {
    const key = keyOf(layer.color);
    const group = groups.get(key);

    if (group) group.push(layer);
    else groups.set(key, [layer]);
  }

  return groups;
};

export const buildSwatches = (layers: BarLayer[], currentLayerName: null | string) => {
  const byPaint = groupLayers(layers, normalizeLayerColor);
  const bySlot = groupLayers(layers, getLayerPaletteColor);
  const swatch = (color: string, matches: BarLayer[]): Swatch => {
    const slot = getLayerPaletteSlot(color);

    return {
      color,
      current: matches.some((layer) => layer.name === currentLayerName),
      key: slot?.key ?? null,
      layers: matches.map((layer) => layer.name),
      number: slot?.number ?? null,
      target: pickTarget(matches, currentLayerName),
    };
  };
  const palette = layerColorPalette.map(({ hex }) => swatch(hex, bySlot.get(hex) ?? []));
  // Stable sort keeps layer order within one slot and among the unnumbered custom colours.
  const afterPalette = palette.length + 1;
  const pill = Array.from(byPaint, ([paint, group]) => swatch(paint, group)).sort(
    (a, b) => (a.number ?? afterPalette) - (b.number ?? afterPalette),
  );

  return { palette, pill: pill.length ? pill : [palette[0]] };
};
