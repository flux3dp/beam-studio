import layerManager from '@core/app/svgedit/layer/layerManager';

import checkPwmImages from './check-pwm-images';

jest.mock('@core/app/svgedit/layer/layerManager', () => ({ getLayerElementByName: jest.fn() }));

test.each([
  ['<image data-pwm="1"/>', true],
  ['<g><use data-bitmap="1" data-pwm="1"/></g>', true],
  ['<use data-bitmap="1" data-pwm="0"/>', false],
  ['<use data-pwm="1"/>', false],
] as const)('checks only requested layers for PWM placements in %s', (body, expected) => {
  const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  layer.innerHTML = body;
  jest.mocked(layerManager.getLayerElementByName).mockImplementation((name) => (name === 'photo' ? layer : null));
  expect(checkPwmImages(['other'])).toBe(false);
  expect(checkPwmImages(['other', 'photo'])).toBe(expected);
});
