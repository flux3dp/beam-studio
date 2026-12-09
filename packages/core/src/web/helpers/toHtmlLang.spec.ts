import toHtmlLang from './toHtmlLang';

describe('test toHtmlLang', () => {
  test.each([
    ['kr', 'ko'],
    ['se', 'sv'],
    ['no', 'nb'],
    ['zh-tw', 'zh-Hant'],
    ['zh-cn', 'zh-Hans'],
  ])('maps the app code %s to %s', (appLang, expected) => {
    expect(toHtmlLang(appLang)).toBe(expected);
  });

  test('keeps codes that are already valid tags', () => {
    expect(toHtmlLang('en')).toBe('en');
    expect(toHtmlLang('ja')).toBe('ja');
  });
});
