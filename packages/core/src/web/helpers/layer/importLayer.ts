import { layerColorPalette } from '@core/app/constants/layerColorPalette';
import normalizeLayerColor from '@core/helpers/color/normalizeLayerColor';

import { attributeMap, initLayerConfig } from './layer-config-helper';

export const canImportIntoLayer = (group: Element): boolean =>
  !group.matches('[display="none"], [data-lock="true"], [data-ref="1"], [data-ref="true"]');

// An empty layer can already describe a process. Compare only settings that are
// actually stored, using the same module and serialized defaults as a new layer.
export const hasInitialLayerSettings = (group: Element): boolean => {
  const color = group.getAttribute('data-color');

  if (color && normalizeLayerColor(color) !== layerColorPalette[0].hex) return false;

  const initial = document.createElementNS(group.namespaceURI, 'g');

  initLayerConfig(initial);

  return Object.values(attributeMap).every(
    (attr) =>
      attr === 'data-color' || !group.hasAttribute(attr) || group.getAttribute(attr) === initial.getAttribute(attr),
  );
};
