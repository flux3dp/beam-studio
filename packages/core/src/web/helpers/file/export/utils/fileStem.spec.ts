import { hasPathSeparator, normalizeFileStem } from './fileStem';

describe('normalizeFileStem', () => {
  it.each([
    ['coaster', 'coaster'],
    ['  coaster  ', 'coaster'],
    ['coaster.beam', 'coaster'],
    ['coaster.BEAM', 'coaster'],
    [' coaster .Beam ', 'coaster'],
    ['杯墊.v2', '杯墊.v2'],
    ['杯墊.v2.beam', '杯墊.v2'],
    ['coaster.beam.beam', 'coaster.beam'],
    ['.beam', ''],
    ['   ', ''],
  ])('%j becomes %j', (value, expected) => {
    expect(normalizeFileStem(value, '.beam')).toBe(expected);
  });
});

describe('hasPathSeparator', () => {
  it('rejects both path separators by default', () => {
    expect(hasPathSeparator('a/b')).toBe(true);
    expect(hasPathSeparator('a\\b')).toBe(true);
    expect(hasPathSeparator('a.b c')).toBe(false);
  });

  it('checks only the given separators', () => {
    expect(hasPathSeparator('a\\b', ['/'])).toBe(false);
  });
});
