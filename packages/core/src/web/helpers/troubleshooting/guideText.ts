import en from '@core/app/lang/en';
import { climate } from '@core/app/lang/troubleshooting/climate';
import { enclosures } from '@core/app/lang/troubleshooting/enclosures';
import { motion } from '@core/app/lang/troubleshooting/motion';
import zhTW from '@core/app/lang/zh-tw';
import type { ILang } from '@core/interfaces/ILang';

// Match the unformatted, original graph text. Display copy never changes a
// branch, a reading limit, a stored answer or a guide's revision.
const phrases = new Map<string, [string, string]>();

for (const pair of [...climate, ...enclosures, ...motion]) {
  phrases.set(pair[0].replaceAll('**', ''), pair);
}

export const guideUI = (lang: ILang) => lang.recent_errors.guide_ui ?? en.recent_errors.guide_ui!;

export const guideText = (source: string, lang: ILang) => phrases.get(source)?.[lang === zhTW ? 1 : 0] ?? source;
