import { workareaConstants } from '@core/app/constants/workarea-constants';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import i18n from '@core/helpers/i18n';
import toHtmlLang from '@core/helpers/toHtmlLang';

import { formatCopyTime } from './formatCopyTime';

export const getCopyLocale = (): string => toHtmlLang(i18n.getActiveLang());

/** Localized date and time of a copy, in the interface language */
export const formatTimeForCopies = (time: number, withSeconds = false): string =>
  formatCopyTime(time, { locale: getCopyLocale(), withSeconds });

/** "beamo", "Beambox II"…; nothing for a work area this version does not know */
export const getWorkareaLabel = (workarea: null | string): null | string =>
  (workarea && workareaConstants[workarea as WorkAreaModel]?.label) || null;

/** "1 draft" / "3 drafts" with the language's plural rule */
export const formatCount = (count: number, one: string, other: string): string => {
  let rule: Intl.LDMLPluralRule = 'other';

  try {
    rule = new Intl.PluralRules(getCopyLocale()).select(count);
  } catch {
    rule = count === 1 ? 'one' : 'other';
  }

  return (rule === 'one' ? one : other).replace('%d', String(count));
};

/** 12 MiB, 0.4 MiB */
export const formatMiB = (bytes: number): string => {
  const mib = bytes / (1024 * 1024);

  return `${mib >= 10 || mib === 0 ? Math.round(mib) : Math.round(mib * 10) / 10} MiB`;
};
