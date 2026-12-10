import React, { useLayoutEffect, useRef } from 'react';

import { PauseCircleFilled, PlayCircleFilled } from '@ant-design/icons';
import { Button } from 'antd';

import useI18n from '@core/helpers/useI18n';

import JobProgress from './JobProgress';
import styles from './MonitorTask.module.scss';
import observeSizes from './observeSizes';
import StopIcon from './StopIcon';

interface TaskFooterProps {
  children: React.ReactNode;
  hideReport: boolean;
}

const TaskFooter = ({ children, hideReport }: TaskFooterProps): React.JSX.Element => {
  const { monitor: t } = useI18n();
  const footer = useRef<HTMLElement>(null);
  const probe = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const row = footer.current;
    const natural = probe.current;

    if (!row || !natural) return undefined;

    return observeSizes(
      () => {
        const width = Math.ceil(natural.getBoundingClientRect().width);
        const css = getComputedStyle(row);
        const available =
          row.clientWidth - Number.parseFloat(css.paddingInlineStart) - Number.parseFloat(css.paddingInlineEnd);

        row.style.setProperty('--monitor-controls-w', `${width}px`);
        row.toggleAttribute('data-stack-controls', width > available);
      },
      row,
      natural,
    );
  }, []);

  return (
    <footer className={styles.footer} ref={footer}>
      <JobProgress hideReport={hideReport} />
      <div className={styles['control-buttons']}>{children}</div>
      <div aria-hidden className={styles.measureBox} inert>
        <div className={styles.probe} ref={probe}>
          <Button danger icon={<StopIcon />} tabIndex={-1}>
            {t.stop_job}
          </Button>
          <div className={styles.pile}>
            <Button icon={<PauseCircleFilled />} tabIndex={-1} type="primary">
              {t.pause}
            </Button>
            <Button icon={<PlayCircleFilled />} tabIndex={-1} type="primary">
              {t.resume}
            </Button>
            <Button icon={<PlayCircleFilled />} tabIndex={-1} type="primary">
              {t.go}
            </Button>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default TaskFooter;
