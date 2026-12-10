import type { ILang } from '@core/interfaces/ILang';

import english from './en';

export const getToolbarLabels = (lang: ILang) => lang.compatibility_toolbar ?? english.compatibility_toolbar!;
