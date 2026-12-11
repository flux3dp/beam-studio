import React from 'react';

import { CheckCircleFilled } from '@ant-design/icons';
import { Button, Spin } from 'antd';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import useI18n from '@core/helpers/useI18n';

import { LayerFigure } from '../Figures';
import styles from '../FirstProjectGuide.module.scss';
import { useFirstProjectGuideStore } from '../store';
import useGuideExample from '../useGuideExample';

/** Open the example image, with its busy, failed, changed and new-project states */
const StarterBlock = (): React.ReactNode => {
  const { first_project_guide: t, topbar } = useI18n();
  const starter = useFirstProjectGuideStore((state) => state.starter);
  const isPaused = useFirstProjectGuideStore((state) => state.isPaused);
  const openStarter = useFirstProjectGuideStore((state) => state.openStarter);
  const restoreStarter = useFirstProjectGuideStore((state) => state.restoreStarter);
  const cancelStarter = useFirstProjectGuideStore((state) => state.cancelStarter);
  const openButton = (
    <Button disabled={isPaused} onClick={openStarter} type="primary">
      {t.open_example}
    </Button>
  );

  return (
    <div className={styles.starter}>
      {match(starter)
        .with('idle', () => openButton)
        .with('loading', () => (
          <>
            <span className={styles.busy} role="status">
              <Spin size="small" /> {t.loading_starter}
            </span>
            <Button onClick={cancelStarter}>{t.cancel}</Button>
          </>
        ))
        .with('loaded', () => (
          <p className={styles.done} role="status">
            <CheckCircleFilled aria-hidden className={styles['done-icon']} />
            {t.example_placed}
          </p>
        ))
        .with('changed', () => (
          <>
            <p role="alert">{t.example_changed}</p>
            <Button disabled={isPaused} onClick={restoreStarter} type="primary">
              {t.restore_example}
            </Button>
          </>
        ))
        .with('failed', () => (
          <>
            <p role="alert">{t.load_failed}</p>
            <Button disabled={isPaused} onClick={openStarter}>
              {t.retry}
            </Button>
          </>
        ))
        .with('needs-new-project', () => (
          <>
            <p role="alert">
              <strong>{t.new_project_title}</strong>
            </p>
            <p>{sprintf(t.new_project_desc, { file: topbar.menu.file, new: topbar.menu.clear_scene })}</p>
            {openButton}
          </>
        ))
        .exhaustive()}
    </div>
  );
};

/**
 * 2 · Open the example: one layer, its size in plain words, and the one button that opens it (or
 * takes the example already on the canvas). Reading: what a layer is, in plain words; no button.
 */
const ExamplePage = (): React.ReactNode => {
  const { first_project_guide: t } = useI18n();
  const { isPhysical } = useGuideExample();

  return (
    <>
      {!isPhysical && <p>{t.read_example}</p>}
      <LayerFigure />
      {isPhysical && <StarterBlock />}
    </>
  );
};

export default ExamplePage;
