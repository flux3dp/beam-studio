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
  target: SwatchTarget;
}

/**
 * The layers the bar works with, bottom to top: laser layers that are not full colour. On printing,
 * UV-ink and full-colour layers the colour does not identify the layer, so the bar leaves them alone.
 */
export const getBarLayers = (layers: Layer[]): BarLayer[] =>
  layers.flatMap((layer) => {
    const group = layer.getGroup();
    const layerModule = getData(group, 'module');

    if (layerModule === undefined || !laserModules.has(layerModule) || getData(group, 'fullcolor')) return [];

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
  layers: BarLayer[],
  currentLayerName: null | string,
): Swatch => {
  const matches = layers.filter((layer) => layer.color === color);

  return {
    color,
    current: matches.some((layer) => layer.name === currentLayerName),
    key,
    layers: matches.map((layer) => layer.name),
    target: resolveTarget(color, layers, currentLayerName),
  };
};

/**
 * The swatches of the bar: the palette in its fixed order, then one swatch for every other colour
 * a laser layer has, in layer order from the bottom.
 */
export const buildSwatches = (
  layers: BarLayer[],
  currentLayerName: null | string,
): { extra: Swatch[]; palette: Swatch[] } => {
  const paletteColors = new Set<string>(layerColorPalette.map(({ hex }) => hex));
  const extraColors = [...new Set(layers.map((layer) => layer.color).filter((color) => !paletteColors.has(color)))];

  return {
    extra: extraColors.map((color) => toSwatch(color, null, layers, currentLayerName)),
    palette: layerColorPalette.map(({ hex, key }) => toSwatch(hex, key, layers, currentLayerName)),
  };
};
