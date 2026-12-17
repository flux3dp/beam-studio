import React, { use, useEffect, useState } from 'react';

import { DownOutlined } from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { Dropdown } from 'antd';

import { CanvasContext } from '@core/app/contexts/CanvasContext';
import { useIsMobile } from '@core/app/stores/screenStore';
import useI18n from '@core/helpers/useI18n';

import styles from './JobActionsButton.module.scss';
import { openJobHistory, openResendLastJob } from './open';

interface JobActionsButtonProps {
  compact?: boolean;
}

/**
 * The ▾ beside Prepare Job File: the last job of the selected machine and its history. Reachable on a
 * blank canvas and without any machine (history is local); with no machine selected it offers the
 * list of all machines. Phones reach the same list from File → Work Manager… and the Dashboard.
 */
const JobActionsButton = ({ compact = false }: JobActionsButtonProps): null | React.JSX.Element => {
  const lang = useI18n();
  const [open, setOpen] = useState(false);
  // opened with Enter or Space: the list takes the focus so the arrow keys move through it
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const isMobile = useIsMobile();
  const { selectedDevice } = use(CanvasContext);

  useEffect(() => {
    if (isMobile) setOpen(false);
  }, [isMobile]);

  // A dialog opened by a shortcut (Find in Beam Studio) takes the focus without a click, which the
  // dropdown does not notice: close the menu once focus lands outside its button and its list.
  useEffect(() => {
    if (!open) return undefined;

    const onFocusIn = ({ target }: FocusEvent) => {
      if (!(target instanceof Element) || target.closest(`.${styles.button}, .${styles.menu}`)) return;

      setOpen(false);
    };

    document.addEventListener('focusin', onFocusIn);

    return () => document.removeEventListener('focusin', onFocusIn);
  }, [open]);

  if (isMobile) return null;

  const items: MenuProps['items'] = [
    { key: 'upload-current', label: lang.production_queue.upload_current },
    { key: 'upload-canvases', label: lang.production_queue.upload_all },
    ...(selectedDevice ? [{ key: 'resend-last', label: lang.job_history.resend_last_job }] : []),
    { key: 'history', label: lang.job_history.job_history },
  ];

  const onClick: MenuProps['onClick'] = ({ key }) => {
    if (key === 'upload-canvases' || key === 'upload-current') {
      void import('@core/app/actions/beambox/export/productionQueue/uploadCanvases').then(({ uploadCanvases }) =>
        uploadCanvases(undefined, undefined, key === 'upload-current' ? 'current' : 'all'),
      );
    } else if (key === 'resend-last' && selectedDevice) {
      void openResendLastJob(selectedDevice);
    } else {
      void openJobHistory({ machine: selectedDevice ?? undefined });
    }
  };

  return (
    <Dropdown
      align={{ offset: [compact ? -4 : 0, 4] }}
      autoFocus={keyboardOpen}
      menu={{ items, onClick }}
      onOpenChange={setOpen}
      open={open}
      overlayClassName={styles.menu}
      placement="bottomRight"
      trigger={['click']}
    >
      <button
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={lang.job_history.actions_label}
        className={styles.button}
        onKeyDown={({ key }) => setKeyboardOpen(key === 'Enter' || key === ' ')}
        onPointerDown={() => setKeyboardOpen(false)}
        title={lang.job_history.actions_label}
        type="button"
      >
        <DownOutlined aria-hidden />
      </button>
    </Dropdown>
  );
};

export default JobActionsButton;
