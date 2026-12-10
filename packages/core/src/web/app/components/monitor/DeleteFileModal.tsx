import React, { use, useEffect, useRef, useState } from 'react';

import { Button, Modal } from 'antd';

import { useMonitorChildModal } from '@core/app/contexts/monitorChildModal';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import useI18n from '@core/helpers/useI18n';

import styles from './DeleteFileModal.module.scss';

export interface DeleteFileTarget {
  name: string;
  path: string;
}

interface DeleteFileModalProps {
  /** Called once the modal has closed; `deleted` tells whether the file was removed. */
  onAfterClose: (deleted: boolean) => void;
  onClose: () => void;
  open: boolean;
  /** The file to delete, captured when the modal opened; kept while it animates out. */
  target: DeleteFileTarget | null;
}

/** Monitor-local confirm for deleting a file from the machine (the shared Alert has no danger button). */
const DeleteFileModal = ({ onAfterClose, onClose, open, target }: DeleteFileModalProps): React.JSX.Element => {
  const lang = useI18n();
  const { currentPath, listedFiles, onDeleteFile } = use(MonitorContext);
  const [isDeleting, setIsDeleting] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const isDeletingRef = useRef(false);
  const deletedRef = useRef(false);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useMonitorChildModal(open);

  useEffect(() => {
    if (!open) return undefined;

    setHasFailed(false);
    deletedRef.current = false;

    // Cancel starts focused, so Enter right after opening cancels (the dialog focuses itself otherwise)
    const timer = setTimeout(() => cancelRef.current?.focus());

    return () => clearTimeout(timer);
  }, [open]);

  const { name = '', path = '' } = target ?? {};
  const fullPath = `${path}/${name}`;
  // after a failure the listing is refreshed: a file that is gone cannot be targeted again
  const isStillListed = currentPath.join('/') === path && listedFiles.includes(name);

  const handleDelete = async () => {
    if (!open || !target || isDeletingRef.current) return;

    isDeletingRef.current = true;
    setIsDeleting(true);
    setHasFailed(false);

    try {
      await onDeleteFile(target.path, target.name);
      deletedRef.current = true;
      onClose();
    } catch (error) {
      console.error('Failed to delete the file from the machine', error);
      setHasFailed(true);
    } finally {
      isDeletingRef.current = false;
      setIsDeleting(false);
    }
  };

  const handleCancel = () => {
    if (isDeletingRef.current) return;

    onClose();
  };

  return (
    <Modal
      afterClose={() => onAfterClose(deletedRef.current)}
      centered
      closable={!isDeleting}
      focusTriggerAfterClose={false}
      footer={[
        <Button autoFocus disabled={isDeleting} key="cancel" onClick={handleCancel} ref={cancelRef}>
          {lang.alert.cancel}
        </Button>,
        <Button danger disabled={!isStillListed} key="delete" loading={isDeleting} onClick={handleDelete}>
          {lang.topbar.menu.delete}
        </Button>,
      ]}
      keyboard={!isDeleting}
      maskClosable={false}
      onCancel={handleCancel}
      open={open}
      title={lang.monitor.delete_from_machine}
    >
      <p className={styles.path}>{fullPath}</p>
      <p>{lang.monitor.confirmFileDelete}</p>
      {hasFailed ? (
        <p className={styles.error} role="alert">
          {lang.monitor.delete_failed}
        </p>
      ) : null}
    </Modal>
  );
};

export default DeleteFileModal;
