import React, { useLayoutEffect, useRef, useState } from 'react';

import { RedoOutlined, SendOutlined, UnorderedListOutlined } from '@ant-design/icons';
import { Button } from 'antd';

import observeSizes from '@core/app/components/monitor/observeSizes';
import { TabConstants } from '@core/app/constants/ipcEvents';
import { openMachines } from '@core/app/pages/Machines/openMachines';
import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import styles from './DashboardJobActions.module.scss';
import { openResendLastJob } from './open';

interface DashboardJobActionsProps {
  device: IDeviceInfo;
}

/**
 * Resend last job… in the Dashboard header, reachable from every tab; it folds to its icon when the
 * machine name needs the room. The machine's job history is the Dashboard's History tab.
 */
const DashboardJobActions = ({ device }: DashboardJobActionsProps): React.JSX.Element => {
  const { device_selection: picker, job_history: t } = useI18n();
  const showMachines = !isWeb() && window.location.hash !== '#' + TabConstants.machinesPath;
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

  const resendButton = (iconOnly: boolean, measuring = false) => (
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
      {resendButton(compact)}
      {showMachines && (
        <Button
          aria-label={picker.machine_list}
          icon={<UnorderedListOutlined aria-hidden />}
          onClick={openMachines}
          title={picker.machine_list}
          type="text"
        />
      )}
      <div aria-hidden className={styles.measureBox} inert>
        <div className={styles.probe} ref={probe}>
          {resendButton(false, true)}
          {showMachines && <Button icon={<UnorderedListOutlined />} tabIndex={-1} type="text" />}
        </div>
      </div>
    </div>
  );
};

export default DashboardJobActions;
