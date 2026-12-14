import React, { useState } from 'react';

import { Progress } from 'antd';
import classNames from 'classnames';

import { getCompatColor } from '@core/helpers/designTokens';
import isWeb from '@core/helpers/is-web';
import { hasTaskRecords } from '@core/helpers/maintenance/essentialCounts';
import useI18n from '@core/helpers/useI18n';

import { useAllClearEdge } from '../useAllClearEdge';
import { useMaintenanceData } from '../useMaintenanceData';

import styles from './Header.module.scss';
import MachineSelect from './MachineSelect';
import UsageSummary from './UsageSummary';

const RING_PULSE_MS = 1400;

/**
 * Dialog header: machine picker, essential-health ring, observed usage, status legend, intro hint and
 * where records are kept.
 */
const Header = (): React.JSX.Element => {
  const t = useI18n().maintenance;
  const { health, record } = useMaintenanceData();

  // Pulse the health ring when the user completes the checklist (same-machine all-clear edge).
  const [pulse, setPulse] = useState(false);

  useAllClearEdge(() => {
    setPulse(true);

    const timer = setTimeout(() => setPulse(false), RING_PULSE_MS);

    return () => clearTimeout(timer);
  });

  return (
    <div className={styles.header}>
      <div className={styles['top-row']}>
        <MachineSelect />
        {/* nothing marked yet: a 0/N score would read as an unhealthy machine, so say how tracking starts */}
        {hasTaskRecords(record) ? (
          <div className={styles.health}>
            <div className={classNames(styles.ring, { [styles['ring-done']]: pulse })}>
              <Progress
                format={() => `${health.ok}/${health.total}`}
                percent={health.total ? Math.round((health.ok / health.total) * 100) : 0}
                size={48}
                strokeColor={getCompatColor(health.allOk ? 'status-normal' : 'primary-blue')}
                type="circle"
              />
            </div>
            <div className={styles.caption}>{t.essential_health}</div>
          </div>
        ) : (
          <div className={styles['first-use']}>{t.first_use}</div>
        )}
      </div>
      <div className={styles.summary}>
        <UsageSummary />
        <div className={styles.legend}>
          <span className={styles.item}>
            <span className={classNames(styles.dot, styles.upToDate)} />
            {t.legend.up_to_date}
          </span>
          <span className={styles.item}>
            <span className={classNames(styles.dot, styles.dueSoon)} />
            {t.legend.due_soon}
          </span>
          <span className={styles.item}>
            <span className={classNames(styles.dot, styles.overdue)} />
            {t.legend.overdue}
          </span>
          <span className={styles.item}>
            <span className={styles.ess}>{t.essential}</span>
            {t.essential_hint}
          </span>
        </div>
      </div>
      {/* records live only where they were entered; this is not part of the printed checklist */}
      <div className={styles.intro}>{isWeb() ? t.storage_note_web : t.storage_note_desktop}</div>
    </div>
  );
};

export default Header;
