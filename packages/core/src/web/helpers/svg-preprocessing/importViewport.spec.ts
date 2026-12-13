import { importViewport } from './importViewport';

it.each([
  ['', 6000, 3750],
  ['width="50%" height="25%"', 3000, 937.5],
  ['width="100%" height="60mm"', 6000, 600],
  ['width="auto" height="60mm"', 6000, 600],
  ['width="100%" height="100%" viewBox="0 0 72 36"', 254, 127],
] as const)('uses worker page units for measurements of %s', (attrs, w, h) => {
  const root = new DOMParser().parseFromString('<svg ' + attrs + '/>', 'image/svg+xml').documentElement;
  const { height, width } = importViewport(root);

  expect((width * 254) / 72).toBeCloseTo(w);
  expect((height * 254) / 72).toBeCloseTo(h);
});
