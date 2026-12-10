import { forgetAllSettings, getRememberedSettings, isSameSettings, rememberSettings } from './rememberedSettings';

describe('test rememberedSettings', () => {
  beforeEach(() => forgetAllSettings());

  it('keeps one snapshot per generator', () => {
    expect(getRememberedSettings('puzzle')).toBeUndefined();
    rememberSettings('puzzle', { rows: 3 });
    rememberSettings('puzzle', { rows: 4 });
    rememberSettings('code', { text: 'a' });

    expect(getRememberedSettings('puzzle')).toEqual({ rows: 4 });
    expect(getRememberedSettings('code')).toEqual({ text: 'a' });
    expect(getRememberedSettings('stamp')).toBeUndefined();
  });

  it('compares settings by value, whatever the key order', () => {
    expect(isSameSettings({ a: 1, b: { c: [1, 2], d: 'x' } }, { a: 1, b: { c: [1, 2], d: 'x' } })).toBe(true);
    expect(isSameSettings({ a: 1, b: { c: [1, 2] } }, { a: 1, b: { c: [2, 1] } })).toBe(false);
    expect(isSameSettings({ a: 1 }, { a: 1, b: 2 })).toBe(false);
  });
});
