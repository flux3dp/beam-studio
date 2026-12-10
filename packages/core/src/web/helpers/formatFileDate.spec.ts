jest.mock('@core/helpers/i18n', () => ({ getActiveLang: () => 'en' }));

import formatFileDate from './formatFileDate';

// ICU versions differ in the kind of space they put before AM/PM
const plain = (text: string) => text.replace(/\s/g, ' ');

describe('test formatFileDate', () => {
  // jest runs in Asia/Taipei: 06:42 UTC is 14:42 there
  const date = '2024-01-09T06:42:04.824942Z';

  it('should follow the conventions of the interface language', () => {
    expect(plain(formatFileDate(date, 'en'))).toBe('Jan 9, 2024, 2:42 PM');
    expect(plain(formatFileDate(date, 'zh-tw'))).toBe('2024年1月9日 下午2:42');
    expect(plain(formatFileDate(date, 'de'))).toBe('09.01.2024, 14:42');
    expect(plain(formatFileDate(date, 'ja'))).toBe('2024/01/09 14:42');
  });

  it('should understand the app codes that are not locale tags', () => {
    // Korean and Swedish, which the app calls kr and se
    expect(plain(formatFileDate(date, 'kr'))).toBe('2024. 1. 9. 오후 2:42');
    expect(plain(formatFileDate(date, 'se'))).toBe('9 jan. 2024 14:42');
  });

  it('should use the active language by default and survive bad input', () => {
    expect(plain(formatFileDate(date))).toBe('Jan 9, 2024, 2:42 PM');
    expect(formatFileDate('not a date')).toBe('');
    expect(plain(formatFileDate(date, 'not_a_locale'))).toBe('Jan 9, 2024, 2:42 PM');
  });
});
