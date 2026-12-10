import { sprintf } from 'sprintf-js';

import { helpArticleIdFor, helpArticleUrl, LESSONS } from '@core/app/components/dialogs/Flux101/catalog';
import { getMaintenanceHelpUrl } from '@core/app/constants/maintenance/meta';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { workareaConstants, workAreaSet } from '@core/app/constants/workarea-constants';
import langEn from '@core/app/lang/en';
import { getActiveLang } from '@core/helpers/i18n';
import type { ILang } from '@core/interfaces/ILang';

import type { FindResult } from '../types';

const ARTICLE_ORDER_BASE = 200_000;

interface ArticleOptions {
  isOnline: boolean;
  lang: ILang;
  /** the document's machine model, which picks the per-model articles */
  workarea: WorkAreaModel;
}

/** A FLUX 101 lesson's Help Center article, for the model when the lesson has one per model. */
const getLessonUrl = (lessonId: string, workarea: WorkAreaModel): string | undefined => {
  const lesson = LESSONS.find(({ id }) => id === lessonId);
  const articleId = lesson ? helpArticleIdFor(lesson, workarea) : undefined;

  return articleId ? helpArticleUrl(articleId) : undefined;
};

const makeArticle = (
  id: string,
  { aliases, enLabel, label, url }: { aliases: string[]; enLabel: string; label: string; url: string },
  { isOnline, lang }: Pick<ArticleOptions, 'isOnline' | 'lang'>,
  index: number,
): FindResult => ({
  activation: { type: 'external', url },
  aliases,
  disabled: !isOnline,
  enLabel,
  enPath: [langEn.topbar.menu.help_center],
  external: true,
  id: `article:${id}`,
  kind: 'article',
  label,
  order: ARTICLE_ORDER_BASE + index,
  path: [lang.topbar.menu.help_center],
  reason: isOnline ? undefined : lang.find_in_beam_studio.needs_internet,
});

/**
 * The curated Help Center articles (PRD open decision 1): Materials & Compatibility, the model's
 * Safety Consideration and maintenance guide where it has them. Reviewed titles, existing article ids,
 * zh-tw or en-us pages as the FLUX 101 course and the maintenance checklist already link them.
 */
export const getArticleResults = ({ isOnline, lang, workarea }: ArticleOptions): FindResult[] => {
  const options = { isOnline, lang };
  const articles: FindResult[] = [];
  const materialsUrl = getLessonUrl('1-3', workarea);
  const safetyUrl = getLessonUrl('1-2', workarea);
  const maintenanceUrl = getMaintenanceHelpUrl(workarea);

  if (materialsUrl) {
    articles.push(
      makeArticle(
        'materials',
        {
          aliases: ['material', 'materials', '材料'],
          enLabel: langEn.flux_101.lessons['1-3'],
          label: lang.flux_101.lessons['1-3'],
          url: materialsUrl,
        },
        options,
        articles.length,
      ),
    );
  }

  if (safetyUrl) {
    articles.push(
      makeArticle(
        'safety',
        {
          aliases: ['safety', '安全'],
          enLabel: langEn.flux_101.lessons['1-2'],
          label: lang.flux_101.lessons['1-2'],
          url: safetyUrl,
        },
        options,
        articles.length,
      ),
    );
  }

  if (maintenanceUrl && workAreaSet.has(workarea)) {
    const model = workareaConstants[workarea].label;

    articles.push(
      makeArticle(
        'maintenance',
        {
          aliases: ['maintenance', '維護', '保養'],
          enLabel: sprintf(langEn.find_in_beam_studio.maintenance_guide, { model }),
          label: sprintf(lang.find_in_beam_studio.maintenance_guide, { model }),
          url: maintenanceUrl,
        },
        options,
        articles.length,
      ),
    );
  }

  return articles;
};

/** The Help Center's own search, for the exact query, in the interface language's Help Center. */
export const getHelpCenterSearchUrl = (query: string): string => {
  const locale = getActiveLang() === 'zh-tw' ? 'zh-tw' : 'en-us';

  return `https://support.flux3dp.com/hc/${locale}/search?query=${encodeURIComponent(query)}`;
};

/**
 * Below the local results: search the Help Center for what was typed. Nothing is sent while typing;
 * the query leaves the app only when this row is chosen.
 */
export const getHelpCenterSearchResult = (
  query: string,
  { isOnline, lang }: Pick<ArticleOptions, 'isOnline' | 'lang'>,
): FindResult => ({
  activation: { type: 'external', url: getHelpCenterSearchUrl(query) },
  aliases: [],
  disabled: !isOnline,
  external: true,
  id: 'help-center-search',
  kind: 'help-center',
  label: sprintf(lang.find_in_beam_studio.search_help_center, { query }),
  order: Number.MAX_SAFE_INTEGER,
  path: [],
  reason: isOnline ? undefined : lang.find_in_beam_studio.needs_internet,
});
