import colorConstants from '@core/app/constants/color-constants';
import { getLayerPaletteColor } from '@core/app/constants/layerColorPalette';
import layerManager from '@core/app/svgedit/layer/layerManager';

/**
 * The default colour of a new layer: the first palette colour no layer of the document has yet, so
 * a new layer does not repeat a colour while free ones remain (the layer colour bar treats a colour
 * as a layer). Once every colour is taken the sequence carries on and wraps.
 */
class RandomColorHelper {
  private currentIdx = 0;

  public reset() {
    this.currentIdx = 0;
  }

  public getNextColor() {
    const colors = colorConstants.randomLayerColors;
    const used = new Set<string>();

    layerManager.getAllLayers().forEach((layer) => {
      const color = layer.getColor();

      if (color) used.add(getLayerPaletteColor(color));
    });

    const free = colors.find((color) => !used.has(color));

    if (free) return free;

    const color = colors[this.currentIdx % colors.length];

    this.currentIdx = (this.currentIdx + 1) % colors.length;

    return color;
  }
}

const randomColorHelper = new RandomColorHelper();

export default {
  getColor: (): string => randomColorHelper.getNextColor(),
  reset: (): void => randomColorHelper.reset(),
};
