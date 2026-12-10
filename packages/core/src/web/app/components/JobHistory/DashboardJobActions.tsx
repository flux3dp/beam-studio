import React, { useLayoutEffect, useRef, useState } from 'react';

import { HistoryOutlined, RedoOutlined, SendOutlined } from '@ant-design/icons';
import { Button } from 'antd';

import observeSizes from '@core/app/components/monitor/observeSizes';
import useI18n from '@core/helpers/useI18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import styles from './DashboardJobActions.module.scss';
import { openJobHistory, openResendLastJob } from './open';

interface DashboardJobActionsProps {
  device: IDeviceInfo;
}

const DashboardJobActions = ({ device }: DashboardJobActionsProps): React.JSX.Element => {
  const { job_history: t } = useI18n();
  const probe = useRef<HTMLDivElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);

  useLayoutEffect(() => {
    const full = probe.current;
    const group = actions.current;
    const header = group?.closest<HTMLElement>('[data-monitor-header]');
    const badge = header?.querySelector<HTMLElement>('[data-monitor-status]');

    if (!header || !badge || !full) return undefined;

    const measure = () => {
      // Header padding includes the close button and its gap. The other two gaps are 12px each.
      const css = getComputedStyle(header);
      const inner =
        header.clientWidth - Number.parseFloat(css.paddingInlineStart) - Number.parseFloat(css.paddingInlineEnd);

      setCompact(
        inner - badge.getBoundingClientRect().width - full.getBoundingClientRect().width - 24 < 120 ||
          window.innerWidth <= 600,
      );
    };

    return observeSizes(measure, header, badge, full);
  }, []);

  const openFrom = (event: React.MouseEvent<HTMLElement>, open: () => Promise<void>) => {
    // Safari does not focus a button on a mouse click. The child dialog restores this element.
    event.currentTarget.focus();
    void open();
  };

  const buttons = (iconOnly: boolean, measuring = false) => (
    <>
      <Button
        aria-label={t.resend_last_job}
        icon={iconOnly ? <SendOutlined /> : <RedoOutlined />}
        onClick={measuring ? undefined : (event) => openFrom(event, () => openResendLastJob(device))}
        tabIndex={measuring ? -1 : undefined}
        title={t.resend_last_job}
        type="text"
      >
        {iconOnly ? null : t.resend_last_job}
      </Button>
      <Button
        aria-label={t.job_history}
        icon={<HistoryOutlined />}
        onClick={measuring ? undefined : (event) => openFrom(event, () => openJobHistory({ machine: device }))}
        tabIndex={measuring ? -1 : undefined}
        title={t.job_history}
        type="text"
      >
        {iconOnly ? null : t.job_history}
      </Button>
    </>
  );

  return (
    <div
      className={styles.actions}
      data-compact={compact}
      data-monitor-actions
      onMouseDown={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      // Stop the delegated capture before react-draggable's native capturing touchstart listener.
      onTouchStartCapture={(event) => event.stopPropagation()}
      ref={actions}
    >
      {buttons(compact)}
      <div aria-hidden className={styles.measureBox} inert>
        <div className={styles.probe} ref={probe}>
          {buttons(false, true)}
        </div>
      </div>
    </div>
  );
};

export default DashboardJobActions;
