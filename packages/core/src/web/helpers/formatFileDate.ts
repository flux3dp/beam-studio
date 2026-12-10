import i18n from '@core/helpers/i18n';
import toHtmlLang from '@core/helpers/toHtmlLang';

/**
 * When a file was last changed, written the way the interface language writes dates:
 * "Dec 9, 2026, 5:30 PM" in English, "2026年12月9日 下午5:30" in zh-TW, "09.12.2026, 17:30" in German.
 */
const formatFileDate = (date: Date | number | string, lang: string = i18n.getActiveLang()): string => {
  const value = new Date(date);

  if (Number.isNaN(value.getTime())) return '';

  const options: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' };

  try {
    return new Intl.DateTimeFormat(toHtmlLang(lang), options).format(value);
  } catch {
    // an unknown tag throws: any readable date beats none
    return new Intl.DateTimeFormat('en', options).format(value);
  }
};

export default formatFileDate;
