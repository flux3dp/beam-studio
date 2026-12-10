import React, { useEffect, useRef, useState } from 'react';

import { Button, Modal } from 'antd';

import { subscribeJobHistoryChanged } from '@core/helpers/job-history/sync';
import useI18n from '@core/helpers/useI18n';

import styles from './ConfirmDelete.module.scss';

export interface ConfirmDeleteProps {
  /** The question, worked out again whenever another tab changes history; null: nothing left to delete */
  describe: () => Promise<null | string>;
  onDone: (confirmed: boolean) => void;
}

/** One confirmation for deleting a job and for lowering the limit; Cancel is the default */
const ConfirmDelete = ({ describe, onDone }: ConfirmDeleteProps): React.JSX.Element => {
  const lang = useI18n();
  const [question, setQuestion] = useState<null | string>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let isActive = true;
    const update = async () => {
      const next = await describe();

      if (!isActive) return;

      // another tab already removed what this was about: nothing to confirm any more
      if (next === null) onDone(false);
      else setQuestion(next);
    };

    void update();

    const unsubscribe = subscribeJobHistoryChanged(() => void update());

    return () => {
      isActive = false;
      unsubscribe();
    };
  }, [describe, onDone]);

  useEffect(() => {
    if (question) cancelRef.current?.focus();
  }, [question]);

  return (
    <Modal
      centered
      footer={
        <div className={styles.footer}>
          <Button onClick={() => onDone(false)} ref={cancelRef}>
            {lang.alert.cancel}
          </Button>
          <Button danger disabled={!question} onClick={() => onDone(true)} type="primary">
            {lang.job_history.delete}
          </Button>
        </div>
      }
      onCancel={() => onDone(false)}
      open
      title={question}
      width={400}
    >
      <p className={styles.note}>{lang.job_history.delete_files_note}</p>
    </Modal>
  );
};

export default ConfirmDelete;
