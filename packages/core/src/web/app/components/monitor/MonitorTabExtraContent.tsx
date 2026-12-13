import React, { use, useRef, useState } from 'react';

import classNames from 'classnames';

import { ItemType, Mode } from '@core/app/constants/monitor-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import { useIsMobile } from '@core/app/stores/screenStore';
import useI18n from '@core/helpers/useI18n';

import type { DeleteFileTarget } from './DeleteFileModal';
import DeleteFileModal from './DeleteFileModal';
import styles from './MonitorTabExtraContent.module.scss';

const transferTray = <path d="M2.5 12.5V16A1.5 1.5 0 0 0 4 17.5h12a1.5 1.5 0 0 0 1.5-1.5v-3.5" />;

const MonitorTabExtraContent = (): React.ReactNode => {
  const lang = useI18n();
  const isMobile = useIsMobile();
  const { currentPath, fileListRef, highlightedItem, listedFiles, mode, onDownload, showUploadDialog } =
    use(MonitorContext);
  const deleteButtonRef = useRef<HTMLButtonElement>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteFileTarget | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  if (mode !== Mode.FILE) {
    return null;
  }

  // the selected file must still be in the listing shown, so a stale selection cannot be acted on
  const hasSelectedFile =
    highlightedItem?.type === ItemType.FILE && !!highlightedItem.name && listedFiles.includes(highlightedItem.name);
  const canUpload = currentPath.length > 0;
  const btnClassName = classNames(styles.btn, { [styles.mobile]: isMobile });

  const openDeleteModal = () => {
    if (!hasSelectedFile) return;

    setDeleteTarget({ name: highlightedItem.name!, path: currentPath.join('/') });
    setIsDeleteOpen(true);
  };

  const handleAfterClose = (deleted: boolean) => {
    if (deleted) fileListRef?.current?.focus();
    else deleteButtonRef.current?.focus();
  };

  return (
    <>
      <button
        aria-label={lang.monitor.upload_task_file}
        className={btnClassName}
        disabled={!canUpload}
        onClick={showUploadDialog}
        title={lang.monitor.upload_task_file}
        type="button"
      >
        <svg aria-hidden className={styles.icon} viewBox="0 0 20 20">
          <path d="M10 13V2.5 M5.75 6.75 10 2.5l4.25 4.25" />
          {transferTray}
        </svg>
      </button>
      <button
        aria-label={lang.monitor.download}
        className={btnClassName}
        disabled={!hasSelectedFile}
        onClick={onDownload}
        title={lang.monitor.download}
        type="button"
      >
        <svg aria-hidden className={styles.icon} viewBox="0 0 20 20">
          <path d="M10 2.5V13 M5.75 8.75 10 13l4.25-4.25" />
          {transferTray}
        </svg>
      </button>
      <button
        aria-label={lang.monitor.delete_from_machine}
        className={btnClassName}
        disabled={!hasSelectedFile}
        onClick={openDeleteModal}
        ref={deleteButtonRef}
        title={lang.monitor.delete_from_machine}
        type="button"
      >
        <svg aria-hidden className={styles.icon} viewBox="0 0 20 20">
          <path d="M3 5h14 M7 5V3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
          <path d="M4.5 5l.8 11.5A1.6 1.6 0 0 0 7 18h6a1.6 1.6 0 0 0 1.7-1.5L15.5 5 M8.25 8.5v6 M11.75 8.5v6" />
        </svg>
      </button>
      <DeleteFileModal
        onAfterClose={handleAfterClose}
        onClose={() => setIsDeleteOpen(false)}
        open={isDeleteOpen}
        target={deleteTarget}
      />
    </>
  );
};

export default MonitorTabExtraContent;
