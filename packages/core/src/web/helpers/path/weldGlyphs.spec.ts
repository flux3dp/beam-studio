import { readPaths } from '@core/app/svgedit/dashes/geometry';
import weldPath from './weldPath';

it('trims an inner hole where the next letter overlaps it', () => {
  const glyphs = ['M0 0H10V10H0Z M2 2V8H8V2Z', 'M6 0H16V10H6Z'];
  const result = readPaths(weldPath(glyphs.join(' '), glyphs));

  expect(result.children).toHaveLength(2);
  expect(Math.abs(result.area)).toBeCloseTo(136);
});

it('joins edge overlaps, preserving disjoint dots and whitespace', () => {
  const glyphs = ['M0 0H10V10H0Z', 'M5 0H15V10H5Z', '', 'M20 0H21V1H20Z'];
  const result = readPaths(weldPath(glyphs.join(' '), glyphs));

  expect(result.children).toHaveLength(2);
  expect(Math.abs(result.area)).toBeCloseTo(151);
});
