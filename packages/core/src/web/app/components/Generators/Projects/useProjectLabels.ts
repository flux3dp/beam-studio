import en from '@core/app/lang/en';
import { getActiveLang } from '@core/helpers/i18n';
import useI18n from '@core/helpers/useI18n';

export default function useProjectLabels() {
  const lang = useI18n();

  return { lang, locale: getActiveLang() === 'zh-tw' ? 1 : 0, t: lang.generator_projects ?? en.generator_projects! };
}
