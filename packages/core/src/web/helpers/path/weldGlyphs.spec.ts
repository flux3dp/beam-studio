import { readPaths } from '@core/app/svgedit/dashes/geometry';
import weldPath, { weldGlyphGroups } from './weldPath';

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

describe('weldGlyphGroups', () => {
  const ring = 'M0 0H10V10H0Z M2 2V8H8V2Z';

  it('keeps separate glyphs intact, including short triangular counters and detached strokes', () => {
    const a = 'M0 9L5 0L10 9L8 9L7 7L3 7L2 9Z M5 3L4 5L6 5Z';
    const i = 'M12 0H13V1H12Z M12 3H13V9H12Z';
    const three = 'M16 0H24V1H16Z M17 4H23V5H17Z M15 8H25V9H15Z';

    expect(weldGlyphGroups([a, ' ', i, '', three])).toEqual([a, i, three]);
    expect(weldGlyphGroups(['', ' '])).toEqual([]);
  });

  it('keeps letters with overlapping bounds separate, even when one sits in a hole', () => {
    const dot = 'M4 4H6V6H4Z';
    const left = 'M0 20L9 20L0 29Z';
    const right = 'M10 30L1 30L10 21Z';

    expect(weldGlyphGroups([ring, dot, right, left])).toEqual([ring, dot, right, left]);
  });

  it('welds chains across a shared boundary and overlapping strokes in shaping order', () => {
    const detached = 'M30 0Q35 0 35 5L30 5Z';
    const result = weldGlyphGroups([detached, 'M15 0H25V10H15Z', ring, 'M6 0H15V10H6Z']);

    expect(result).toHaveLength(2);
    expect(result[0]).toBe(detached);
    expect(readPaths(result[1]).children).toHaveLength(2);
    expect(Math.abs(readPaths(result[1]).area)).toBeCloseTo(226);
  });

  it('joins a whole glyph if only a detached contour is contained in another stroke', () => {
    const result = weldGlyphGroups([ring, 'M4 4H6V6H4Z M0.5 4H1V5H0.5Z']);

    expect(result).toHaveLength(1);
    expect(Math.abs(readPaths(result[0]).area)).toBeCloseTo(68);
  });
});
