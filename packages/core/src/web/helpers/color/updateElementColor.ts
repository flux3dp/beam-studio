import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import setElementsColor, { applyBitmapFilter } from '@core/helpers/color/setElementsColor';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';

const defaultColor = '#000';

const updateElementColor = (
  elem: Element,
  options?: { grayscalePrepared?: boolean; preserveFillOpacity?: boolean; preserveStrokeWidth?: boolean },
): void => {
  const layer = getObjectLayer(elem as SVGElement)?.elem;
  const isFullColor = layer?.getAttribute('data-fullcolor') === '1';
  const color = useGlobalPreferenceStore.getState().use_layer_color ? layer?.getAttribute('data-color') : defaultColor;

  // A monochrome import owns the display pixels. Only apply the layer tint:
  // regenerating from the SVG frame would duplicate the work at a different resolution.
  if (options?.grayscalePrepared && !isFullColor && elem.localName === 'image') {
    applyBitmapFilter(elem, color ?? defaultColor, false);

    return;
  }

  setElementsColor([elem], color!, isFullColor, options);
};

export default updateElementColor;
