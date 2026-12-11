import { laserModules } from '@core/app/constants/layer-module/layer-modules';
import type { LayerColorKey } from '@core/app/constants/layerColorPalette';
import { layerColorPalette, normalizeLayerColor } from '@core/app/constants/layerColorPalette';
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

export const resolveTarget = (color: string, layers: BarLayer[], currentLayerName: null | string): SwatchTarget => {
  const matches = layers.filter((layer) => layer.color === color);
  const usable = pick(
    matches.filter((layer) => !layer.locked && layer.visible),
    currentLayerName,
  );

  if (usable) return { name: usable.name, type: 'layer' };

  const blocked = pick(matches, currentLayerName);

  return blocked ? { name: blocked.name, type: 'blocked' } : { type: 'new' };
};

const toSwatch = (
  color: string,
  key: LayerColorKey | null,
  number: null | number,
  layers: BarLayer[],
  currentLayerName: null | string,
): Swatch => {
  const matches = layers.filter((layer) => layer.color === color);

  return {
    color,
    current: matches.some((layer) => layer.name === currentLayerName),
    key,
    layers: matches.map((layer) => layer.name),
    number,
    target: resolveTarget(color, layers, currentLayerName),
  };
};

/**
 * Every swatch the bar knows: the twenty palette colours in their fixed order (the Move to list),
 * and one swatch for every other colour a laser layer has, in layer order from the bottom.
 */
export const buildSwatches = (
  layers: BarLayer[],
  currentLayerName: null | string,
): { extra: Swatch[]; palette: Swatch[] } => {
  const paletteColors = new Set<string>(layerColorPalette.map(({ hex }) => hex));
  const extraColors = [...new Set(layers.map((layer) => layer.color).filter((color) => !paletteColors.has(color)))];

  return {
    extra: extraColors.map((color) => toSwatch(color, null, null, layers, currentLayerName)),
    palette: layerColorPalette.map(({ hex, key }, index) => toSwatch(hex, key, index + 1, layers, currentLayerName)),
  };
};

/**
 * The swatches on the pill: only the colours a layer has, palette colours in palette order and then
 * the document's other colours. A document whose laser layers all went (or has none) still shows
 * black 1, the colour of the default layer, so there is always a swatch to click.
 */
export const getPillSwatches = ({ extra, palette }: { extra: Swatch[]; palette: Swatch[] }): Swatch[] => {
  const used = [...palette, ...extra].filter((swatch) => swatch.layers.length > 0);

  return used.length ? used : [palette[0]];
};
