import React, { use, useRef, useState } from 'react';

import { Button } from 'antd';

import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import { ItemType } from '@core/app/constants/monitor-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import useI18n from '@core/helpers/useI18n';

import styles from './SelectedItemRow.module.scss';

/**
 * The selected item's full name and its action under the file grid: Open for a folder, Preview for a
 * file (the same as double-clicking it), so touch users need no double tap. Preview never starts a job.
 */
const SelectedItemRow = (): React.JSX.Element => {
  const lang = useI18n();
  const { highlightedItem, onSelectFile, onSelectFolder } = use(MonitorContext);
  const rowRef = useRef<HTMLDivElement>(null);
  const isBusyRef = useRef(false);
  const [isLoading, setIsLoading] = useState(false);
  const { name, type } = highlightedItem;
  const isFile = type === ItemType.FILE && !!name;
  const isFolder = type === ItemType.FOLDER && !!name;

  const focusActiveTab = () => {
    // the Job tab is active once the preview loads
    setTimeout(() => {
      rowRef.current?.closest('.ant-tabs')?.querySelector<HTMLElement>('.ant-tabs-tab-active [role="tab"]')?.focus();
    });
  };

  const handleClick = async () => {
    if (!name || isBusyRef.current) return;

    if (isFolder) {
      onSelectFolder(name);

      return;
    }

    isBusyRef.current = true;
    setIsLoading(true);

    try {
      await onSelectFile(name, undefined);
      focusActiveTab();
    } catch (error) {
      console.error('Failed to open the file preview', error);
      MessageCaller.openMessage({
        content: lang.monitor.file_preview_failed,
        key: 'monitor.file_preview_failed',
        level: MessageLevel.ERROR,
      });
    } finally {
      isBusyRef.current = false;
      setIsLoading(false);
    }
  };

  return (
    <div className={styles.row} ref={rowRef}>
      <div className={styles.name}>{isFile || isFolder ? name : ''}</div>
      <Button
        aria-description={isFile || isFolder ? name : undefined}
        disabled={!isFile && !isFolder}
        loading={isLoading}
        onClick={handleClick}
      >
        {isFile ? lang.global.preview : lang.topbar.menu.open}
      </Button>
    </div>
  );
};

export default SelectedItemRow;
