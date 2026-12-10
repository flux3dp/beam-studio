import React, { use, useRef } from 'react';

import { Button } from 'antd';

import { ItemType } from '@core/app/constants/monitor-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import useI18n from '@core/helpers/useI18n';

import focusActiveTab from './focusActiveTab';
import styles from './SelectedItemRow.module.scss';
import useOpenItem from './useOpenItem';

/**
 * The selected item's full name and its action under the file grid: Open for a folder, Preview for a
 * file (the same as double-clicking it), so touch users need no double tap. Preview never starts a job.
 */
const SelectedItemRow = (): React.JSX.Element => {
  const lang = useI18n();
  const { highlightedItem } = use(MonitorContext);
  const rowRef = useRef<HTMLDivElement>(null);
  const { isLoading, openItem } = useOpenItem();
  const { name, type } = highlightedItem;
  const isFile = type === ItemType.FILE && !!name;
  const isFolder = type === ItemType.FOLDER && !!name;

  const handleClick = () => {
    if (!name || !type) return;

    openItem({ name, type }, () => focusActiveTab(rowRef.current));
  };

  return (
    <div className={styles.row} ref={rowRef}>
      <div className={styles.name} tabIndex={isFile || isFolder ? 0 : undefined}>
        {isFile || isFolder ? name : ''}
      </div>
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
