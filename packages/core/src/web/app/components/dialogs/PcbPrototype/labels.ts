import type { HoleRow } from './drilling';
import type { Translate } from './project';
import type { Role } from './types';

export const sideLabels = (t: Translate) => ({ bottom: t('Bottom', '底層'), top: t('Top', '頂層') });
export const roleLabels = (t: Translate): Record<Role, string> => ({
  ...sideLabels(t),
  drill: t('Drill', '鑽孔'),
  outline: t('Outline', '板框'),
  reference: t('Reference only', '僅參考'),
  unknown: t('Assign…', '指定圖層…'),
});
export const externalCount = (rows: HoleRow[]) => rows.filter((r) => r.route === 'external' || r.route === 'uv').length;
