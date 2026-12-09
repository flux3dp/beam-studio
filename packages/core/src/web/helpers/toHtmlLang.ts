/** The app's own language codes that are not valid BCP 47 tags, or name the wrong language. */
const overrides: Record<string, string> = {
  kr: 'ko',
  no: 'nb',
  se: 'sv',
  'zh-cn': 'zh-Hans',
  'zh-tw': 'zh-Hant',
};

/** App language code → the tag to put in `<html lang>`, which screen readers and translate prompts read. */
const toHtmlLang = (appLang: string): string => overrides[appLang] ?? appLang;

export default toHtmlLang;
