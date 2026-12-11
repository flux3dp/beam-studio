import React from 'react';

import { Button, Tooltip } from 'antd';

import { helpArticleIdFor, helpArticleUrl, LESSONS } from '@core/app/components/dialogs/Flux101/catalog';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import styles from './FirstProjectGuide.module.scss';

/** FLUX 101 lesson 2-1: the beamo II Unboxing Guide, whose What's in the Box lists the plank (item 18) */
const UNBOXING_LESSON = '2-1';

/**
 * What to engrave on: the wood plank from beamo II's accessory box, with the Unboxing Guide one
 * click away (opened in the browser, in the reader's language where the Help Center has it)
 */
const WoodPlank = (): React.ReactNode => {
  const { first_project_guide: t } = useI18n();
  const lesson = LESSONS.find(({ id }) => id === UNBOXING_LESSON);
  const articleId = lesson && helpArticleIdFor(lesson, 'fbm2');

  return (
    <p className={styles.plank}>
      <span>{t.wood_plank}</span>
      {articleId && (
        <Tooltip title={t.unboxing_item}>
          <Button className={styles.link} onClick={() => browser.open(helpArticleUrl(articleId))} type="link">
            {t.unboxing_guide}
          </Button>
        </Tooltip>
      )}
    </p>
  );
};

export default WoodPlank;
