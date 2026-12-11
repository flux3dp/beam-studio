import React from 'react';

import { Button, Spin } from 'antd';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import useI18n from '@core/helpers/useI18n';

import { ExampleFigure, LayerFigure } from '../Figures';
import styles from '../FirstProjectGuide.module.scss';
import { useFirstProjectGuideStore } from '../store';
import useGuideExample from '../useGuideExample';

/** Open the example image, with its busy, failed and new-project states */
const StarterBlock = (): React.ReactNode => {
  const { first_project_guide: t, topbar } = useI18n();
  const { copy } = useGuideExample();
  const starter = useFirstProjectGuideStore((state) => state.starter);
  const isPaused = useFirstProjectGuideStore((state) => state.isPaused);
  const openStarter = useFirstProjectGuideStore((state) => state.openStarter);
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
        .with('loaded', () => <p className={styles.done} role="status">{`${copy.name} · ${t.one_engraving_layer}`}</p>)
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
 * 2 · Open the example: the same picture, its size and its one engraving layer. Physical: the
 * reviewed settings, read-only, and the one button that imports it. Reading: what a layer is, in
 * plain words; no load button.
 */
const ExamplePage = (): React.ReactNode => {
  const { first_project_guide: t } = useI18n();
  const { copy, isPhysical, pack, sizeMm } = useGuideExample();
  const { recipe } = pack;

  if (!isPhysical) {
    return (
      <>
        <p>{t.read_example}</p>
        <LayerFigure />
      </>
    );
  }

  return (
    <>
      <ExampleFigure title={copy.name} />
      <div className={styles.facts}>
        <span>{t.one_engraving_layer}</span>
        {recipe && sizeMm && (
          <span>
            {sprintf(t.recipe, { passes: recipe.passes, power: recipe.power, size: sizeMm, speed: recipe.speed })}
          </span>
        )}
      </div>
      <StarterBlock />
    </>
  );
};

export default ExamplePage;
