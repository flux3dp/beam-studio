import { normalizeBeamGoLayers } from './normalizeBeamGoLayers';

const group = document.createElement('g');

jest.mock('@core/app/svgedit/layer/layerManager', () => ({ getAllLayers: () => [{ getGroup: () => group }] }));
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  attributeMap: {
    fillDwellTime: 'data-fillDwellTime',
    fillInterleave: 'data-fillInterleave',
    focus: 'data-focus',
    focusStep: 'data-focusStep',
    frequency: 'data-frequency',
    pulseWidth: 'data-pulseWidth',
    qPulseWidth: 'data-qPulseWidth',
    wobbleDiameter: 'data-wobbleDiameter',
    wobbleStep: 'data-wobbleStep',
  },
  getDefaultConfig: () => ({
    fillDwellTime: -50000,
    fillInterleave: false,
    focus: -2,
    focusStep: -2,
    frequency: 10,
    pulseWidth: 0,
    qPulseWidth: 0,
    wobbleDiameter: 0,
    wobbleStep: 0,
  }),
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

test('line pause, scan order and Z moves from a Promark layer are left out of the export', () => {
  group.setAttribute('data-fillDwellTime', '50000');
  group.setAttribute('data-focus', '1');
  group.setAttribute('data-focusStep', '0.5');
  // last: the revert puts a removed attribute back at the end
  group.setAttribute('data-fillInterleave', '1');

  const image = group.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'image'));

  image.setAttribute('data-pass', '100');
  image.setAttribute('data-zstep', '0.01');

  const before = group.outerHTML;
  const revert = normalizeBeamGoLayers();

  expect(group.getAttribute('data-fillDwellTime')).toBe('-50000');
  expect(group.hasAttribute('data-fillInterleave')).toBe(false);
  expect(group.getAttribute('data-focus')).toBe('-2');
  expect(group.getAttribute('data-focusStep')).toBe('-2');
  expect(image.attributes).toHaveLength(0);

  revert();
  expect(group.outerHTML).toBe(before);
});
