import { onGradientLayer } from './eligibility';

let mockSupported = true;

jest.mock('./model', () => ({ limits: () => ({ moduleId: 15, supported: mockSupported }) }));

const currentImage = () => {
  document.body.innerHTML = '<svg><g class="layer" data-module="15"><image href="blob:ramp"/></g></svg>';

  return document.querySelector('image')!;
};

beforeEach(() => {
  mockSupported = true;
});

it('requires a supported work area both on entry and at commit', () => {
  const image = currentImage();

  expect(onGradientLayer(image)).toBe(true);
  mockSupported = false;
  expect(onGradientLayer(image)).toBe(false);
});

it.each([
  ['data-ref', '1'],
  ['data-repeat', '0'],
  ['data-fullcolor', '1'],
  ['data-module', '5'],
  ['data-module', '2'],
  ['data-diode', '1'],
  ['display', 'none'],
  ['transform', 'translate(42,0)'],
  ['data-text-guide-layer', '1'],
])('keeps special or non-laser sources out of active passes when layer %s = %s', (key, value) => {
  const image = currentImage();

  image.parentElement!.setAttribute(key, value);
  expect(onGradientLayer(image)).toBe(false);
});

it.each([
  ['data-pnc-hidden', '1'],
  ['data-trapezoid', '[]'],
  ['data-stl', '1'],
  ['data-pass-through', '1'],
  ['style', 'opacity:0.5'],
])('rejects image placements with %s', (key, value) => {
  const image = currentImage();

  image.setAttribute(key, value);
  expect(onGradientLayer(image)).toBe(false);
});
