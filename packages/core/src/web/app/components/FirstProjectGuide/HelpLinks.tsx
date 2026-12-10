import React from 'react';

import { Button } from 'antd';

import { helpArticleIdFor, helpArticleUrl, LESSONS } from '@core/app/components/dialogs/Flux101/catalog';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import styles from './FirstProjectGuide.module.scss';

interface HelpLinksProps {
  /** FLUX 101 lessons whose Help Center article fits the step; their titles are the link text */
  lessonIds: string[];
  model: WorkAreaModel;
}

/**
 * The Help Center articles the FLUX 101 course already links for this model (safety, materials,
 * focusing). Extra reading that opens in the browser; the step's own text stays readable offline.
 */
const HelpLinks = ({ lessonIds, model }: HelpLinksProps): React.ReactNode => {
  const lang = useI18n();
  const links = lessonIds.flatMap((lessonId) => {
    const lesson = LESSONS.find(({ id }) => id === lessonId);
    const articleId = lesson && helpArticleIdFor(lesson, model);

    return articleId ? [{ label: lang.flux_101.lessons[lessonId], lessonId, url: helpArticleUrl(articleId) }] : [];
  });

  if (!links.length) return null;

  return (
    <div className={styles.links}>
      <span className={styles['links-label']}>{lang.topbar.menu.help_center}</span>
      <ul>
        {links.map(({ label, lessonId, url }) => (
          <li key={lessonId}>
            <Button className={styles.link} onClick={() => browser.open(url)} type="link">
              {label}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default HelpLinks;
