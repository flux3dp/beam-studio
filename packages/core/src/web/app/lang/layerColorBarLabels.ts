import type { ILang } from '@core/interfaces/ILang';

import english from './en';

/** The layer colour bar's strings, in English until a language has its own block. */
export const getLayerColorBarLabels = (lang: ILang) => lang.layer_color_bar ?? english.layer_color_bar!;
