import layerManager from '@core/app/svgedit/layer/layerManager';
import { attributeMap, getDefaultConfig } from '@core/helpers/layer/layer-config-helper';

// BeamGo has one frequency and no pulse width or wobble; Swiftray refuses any other value
const fixedKeys = ['frequency', 'pulseWidth', 'qPulseWidth', 'wobbleDiameter', 'wobbleStep'] as const;

/** For the export only: a layer keeps the values of its last machine. Returns the revert. */
export const normalizeBeamGoLayers = (): (() => void) => {
  const defaultConfig = getDefaultConfig();
  const reverts: Array<() => void> = [];

  layerManager.getAllLayers().forEach((layer) => {
    const group = layer.getGroup();

    fixedKeys.forEach((key) => {
      const attribute = attributeMap[key];
      const original = group.getAttribute(attribute);

      group.setAttribute(attribute, String(defaultConfig[key]));
      reverts.push(() =>
        original === null ? group.removeAttribute(attribute) : group.setAttribute(attribute, original),
      );
    });
  });

  return () => reverts.forEach((revert) => revert());
};
