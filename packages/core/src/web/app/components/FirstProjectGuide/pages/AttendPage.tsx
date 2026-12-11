import React from 'react';

import { Button } from 'antd';
import { sprintf } from 'sprintf-js';

import useI18n from '@core/helpers/useI18n';

import { DashboardFigure } from '../Figures';
import styles from '../FirstProjectGuide.module.scss';
import { useFirstProjectGuideStore } from '../store';
import useGuideExample from '../useGuideExample';

/**
 * 6 · While it engraves: the Dashboard owns the running job; the guide waits for the operator to
 * say it finished (the footer) and never observes the job itself. "Stopped or unsure?" shows what to
 * check and a new try. Back is for a job that was not started after all.
 */
const AttendPage = (): React.ReactNode => {
  const lang = useI18n();
  const t = lang.first_project_guide;
  const { isPhysical } = useGuideExample();
  const isPaused = useFirstProjectGuideStore((state) => state.isPaused);
  const runReport = useFirstProjectGuideStore((state) => state.runReport);
  const report = useFirstProjectGuideStore((state) => state.report);
  const newAttempt = useFirstProjectGuideStore((state) => state.newAttempt);

  return (
    <>
      <DashboardFigure caption={sprintf(t.attend, { stop: lang.monitor.stop_job })} />
      {isPhysical && isPaused && <p className={styles.hint}>{t.check_dashboard}</p>}
      {isPhysical &&
        (runReport === 'stopped' ? (
          <div className={styles.recovery} role="status">
            <p>{t.recovery_run}</p>
            <Button onClick={newAttempt}>{t.review_again}</Button>
          </div>
        ) : (
          <Button className={styles.link} onClick={() => report('stopped')} type="link">
            {t.interrupted}
          </Button>
        ))}
    </>
  );
};

export default AttendPage;
