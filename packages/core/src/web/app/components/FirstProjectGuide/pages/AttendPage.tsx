import React from 'react';

import { Button } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import useI18n from '@core/helpers/useI18n';

import { DashboardFigure } from '../Figures';
import styles from '../FirstProjectGuide.module.scss';
import { useFirstProjectGuideStore } from '../store';
import useGuideExample from '../useGuideExample';

/**
 * 6 · Stay with the machine: the Dashboard owns the running job (progress, Pause, Stop job, errors).
 * Physical: after the hand-off to Go, the guide asks what the Dashboard shows for this example; it
 * never observes the job itself. Only "finished" leads to the inspection; "not started" goes back to
 * the final check; "running or paused" keeps this page; "stopped or unsure" shows what to check and
 * offers a new attempt from the first page. Reading: the same instructions beside a still of the
 * Dashboard, and no answers.
 */
const AttendPage = (): React.ReactNode => {
  const lang = useI18n();
  const t = lang.first_project_guide;
  const { isPhysical } = useGuideExample();
  const machine = useFirstProjectGuideStore((state) => state.machine);
  const isPaused = useFirstProjectGuideStore((state) => state.isPaused);
  const runReport = useFirstProjectGuideStore((state) => state.runReport);
  const report = useFirstProjectGuideStore((state) => state.report);
  const newAttempt = useFirstProjectGuideStore((state) => state.newAttempt);
  const attend = sprintf(t.attend, { pause: lang.monitor.pause, stop: lang.monitor.stop_job });

  if (!isPhysical) {
    return (
      <>
        <DashboardFigure caption={attend} />
        <p>{lang.tips.machine_no_unattended_operation}</p>
      </>
    );
  }

  return (
    <>
      {/* "still running or paused" answers by bringing the instructions forward */}
      <p className={classNames({ [styles.hint]: runReport === 'running' })} role={runReport ? 'status' : undefined}>
        {attend}
      </p>
      <p>{lang.tips.machine_no_unattended_operation}</p>
      {isPaused && <p className={styles.hint}>{t.check_dashboard}</p>}
      {machine && (
        <fieldset className={styles.answers}>
          <legend className={styles.question}>{sprintf(t.report, { machine: machine.name })}</legend>
          <Button disabled={isPaused} onClick={() => report('finished')} type="primary">
            {t.reported_finished}
          </Button>
          <Button aria-pressed={runReport === 'running'} onClick={() => report('running')}>
            {t.in_progress}
          </Button>
          <Button onClick={() => report('unstarted')}>{t.unstarted}</Button>
          <Button aria-pressed={runReport === 'stopped'} onClick={() => report('stopped')}>
            {t.interrupted}
          </Button>
        </fieldset>
      )}
      {runReport === 'stopped' && (
        <div className={styles.recovery} role="status">
          <p>{t.recovery_run}</p>
          <Button onClick={newAttempt}>{t.review_again}</Button>
        </div>
      )}
    </>
  );
};

export default AttendPage;
