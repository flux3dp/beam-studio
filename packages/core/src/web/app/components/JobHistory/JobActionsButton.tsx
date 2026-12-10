import React, { use } from 'react';

import { DownOutlined } from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { Dropdown } from 'antd';

import { CanvasContext } from '@core/app/contexts/CanvasContext';
import { useIsMobile } from '@core/app/stores/screenStore';
import useI18n from '@core/helpers/useI18n';

import styles from './JobActionsButton.module.scss';
import { openJobHistory, openResendLastJob } from './open';

/**
 * The ▾ beside Prepare Job File: the last job of the selected machine and its history. Reachable on a
 * blank canvas and without any machine (history is local); with no machine selected it offers the
 * list of all machines. Phones reach the same list from File → Work Manager… and the Dashboard.
 */
const JobActionsButton = (): null | React.JSX.Element => {
  const lang = useI18n();
  const isMobile = useIsMobile();
  const { selectedDevice } = use(CanvasContext);

  if (isMobile) return null;

  const items: MenuProps['items'] = [
    ...(selectedDevice ? [{ key: 'resend-last', label: lang.job_history.resend_last_job }] : []),
    { key: 'history', label: lang.job_history.job_history },
  ];

  const onClick: MenuProps['onClick'] = ({ key }) => {
    if (key === 'resend-last' && selectedDevice) void openResendLastJob(selectedDevice);
    else void openJobHistory({ machine: selectedDevice ?? undefined });
  };

  return (
    <Dropdown menu={{ items, onClick }} placement="bottomRight" trigger={['click']}>
      <button
        aria-haspopup="menu"
        aria-label={lang.job_history.actions_label}
        className={styles.button}
        title={lang.job_history.actions_label}
        type="button"
      >
        <DownOutlined aria-hidden />
      </button>
    </Dropdown>
  );
};

export default JobActionsButton;
