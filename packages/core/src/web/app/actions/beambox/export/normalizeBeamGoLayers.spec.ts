import { normalizeBeamGoLayers } from './normalizeBeamGoLayers';

const group = document.createElement('g');

jest.mock('@core/app/svgedit/layer/layerManager', () => ({ getAllLayers: () => [{ getGroup: () => group }] }));
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  attributeMap: {
    frequency: 'data-frequency',
    pulseWidth: 'data-pulseWidth',
    qPulseWidth: 'data-qPulseWidth',
    wobbleDiameter: 'data-wobbleDiameter',
    wobbleStep: 'data-wobbleStep',
  },
  getDefaultConfig: () => ({ frequency: 10, pulseWidth: 0, qPulseWidth: 0, wobbleDiameter: 0, wobbleStep: 0 }),
}));

test('a layer from another machine is exported with the BeamGo values and gets its own back', () => {
  group.setAttribute('data-frequency', '27');
  group.setAttribute('data-qPulseWidth', '1');

  const before = group.outerHTML;
  const revert = normalizeBeamGoLayers();

  expect(group.getAttribute('data-frequency')).toBe('10');
  expect(group.getAttribute('data-qPulseWidth')).toBe('0');
  expect(group.getAttribute('data-wobbleStep')).toBe('0');

  revert();
  expect(group.outerHTML).toBe(before);
});
