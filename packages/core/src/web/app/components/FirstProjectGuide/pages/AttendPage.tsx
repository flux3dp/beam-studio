import React from 'react';

import { sprintf } from 'sprintf-js';

import useI18n from '@core/helpers/useI18n';

import { DashboardFigure } from '../Figures';
import styles from '../FirstProjectGuide.module.scss';
import { useFirstProjectGuideStore } from '../store';
import useGuideExample from '../useGuideExample';

/**
 * 6 · Stay with the machine: the Dashboard owns the running job (progress, Pause, Stop job, errors).
 * Physical: after the hand-off to Go, the guide asks what the Dashboard shows; it never observes the
 * job itself. Reading: the same instructions beside a still of the Dashboard.
 */
const AttendPage = (): React.ReactNode => {
  const lang = useI18n();
  const t = lang.first_project_guide;
  const { isPhysical } = useGuideExample();
  const machine = useFirstProjectGuideStore((state) => state.machine);
  const isPaused = useFirstProjectGuideStore((state) => state.isPaused);
  const attend = sprintf(t.attend, { pause: lang.monitor.pause, stop: lang.monitor.stop_job });

  return (
    <>
      {isPhysical ? <p>{attend}</p> : <DashboardFigure caption={attend} />}
      <p>{lang.tips.machine_no_unattended_operation}</p>
      {isPhysical && machine && <p className={styles.question}>{sprintf(t.report, { machine: machine.name })}</p>}
      {isPhysical && isPaused && <p>{t.check_dashboard}</p>}
    </>
  );
};

export default AttendPage;
