import React, { use, useRef, useState } from 'react';

import { DeleteOutlined, DownloadOutlined, UploadOutlined } from '@ant-design/icons';
import classNames from 'classnames';

import { ItemType, Mode } from '@core/app/constants/monitor-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import { useIsMobile } from '@core/app/stores/screenStore';
import useI18n from '@core/helpers/useI18n';

import type { DeleteFileTarget } from './DeleteFileModal';
import DeleteFileModal from './DeleteFileModal';
import styles from './MonitorTabExtraContent.module.scss';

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
        <UploadOutlined />
      </button>
      <button
        aria-label={lang.monitor.download}
        className={btnClassName}
        disabled={!hasSelectedFile}
        onClick={onDownload}
        title={lang.monitor.download}
        type="button"
      >
        <DownloadOutlined />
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
        <DeleteOutlined className={styles.trash} />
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
