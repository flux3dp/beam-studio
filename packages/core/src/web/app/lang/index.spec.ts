import { langs, supportedLangs } from './index';

describe('supportedLangs', () => {
  test('lists the languages in the fixed display order of both pickers', () => {
    expect(Object.keys(supportedLangs)).toEqual(['id', 'ca', 'cs', 'da', 'de', 'en', 'es', 'fr', 'it', 'ms', 'nl', 'no', 'pl', 'pt', 'fi', 'se', 'vi', 'el', 'th', 'kr', 'ja', 'zh-cn', 'zh-tw']);
  });

  test('has one unique entry per language pack', () => {
    const keys = Object.keys(supportedLangs);

    expect(keys).toHaveLength(23);
    expect(new Set(keys).size).toBe(23);
    expect([...keys].sort()).toEqual(Object.keys(langs).sort());
  });
});
