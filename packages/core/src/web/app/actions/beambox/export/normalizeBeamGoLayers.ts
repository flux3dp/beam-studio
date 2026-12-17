import layerManager from '@core/app/svgedit/layer/layerManager';
import { attributeMap, getDefaultConfig } from '@core/helpers/layer/layer-config-helper';

// What BeamGo has no control for: Swiftray refuses another frequency, a line pause or a Z move,
// and would still apply a scan order the panel cannot show.
const fixedKeys = [
  'frequency',
  'pulseWidth',
  'qPulseWidth',
  'wobbleDiameter',
  'wobbleStep',
  'fillDwellTime',
  'fillInterleave',
  'focus',
  'focusStep',
] as const;
// image depth engraving: passes with a Z step
const imageAttributes = ['data-pass', 'data-zstep'];

/** For the export only: a layer keeps the values of its last machine. Returns the revert. */
export const normalizeBeamGoLayers = (): (() => void) => {
  const defaultConfig = getDefaultConfig();
  const reverts: Array<() => void> = [];
  const set = (element: Element, attribute: string, value: null | string) => {
    const original = element.getAttribute(attribute);

    if (value === null) element.removeAttribute(attribute);
    else element.setAttribute(attribute, value);

    reverts.push(() =>
      original === null ? element.removeAttribute(attribute) : element.setAttribute(attribute, original),
    );
  };

  layerManager.getAllLayers().forEach((layer) => {
    const group = layer.getGroup();

    fixedKeys.forEach((key) => {
      const value = defaultConfig[key];

      set(group, attributeMap[key], value === false ? null : String(value));
    });
    group.querySelectorAll('image').forEach((image) => imageAttributes.forEach((name) => set(image, name, null)));
  });

  return () => reverts.forEach((revert) => revert());
};
