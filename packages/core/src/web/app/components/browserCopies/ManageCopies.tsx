import React, { useEffect } from 'react';

import { Button, Modal } from 'antd';
import { sprintf } from 'sprintf-js';
import { useShallow } from 'zustand/react/shallow';

import { MAX_TOTAL_BYTES } from '@core/helpers/browserCopies/constants';
import type { BrowserCopyRequest } from '@core/helpers/browserCopies/openCopy';
import { getUsage } from '@core/helpers/browserCopies/repository';
import { ensureBrowserCopiesLoaded } from '@core/helpers/browserCopies/service';
import { useBrowserCopiesStore } from '@core/helpers/browserCopies/store';
import useI18n from '@core/helpers/useI18n';

import styles from './BrowserCopies.module.scss';
import confirmTurnOffAndClear from './confirmTurnOffAndClear';
import CopiesList from './CopiesList';
import RetentionChoice from './RetentionChoice';
import { formatCount, formatMiB } from './utils/copyLabels';

interface ManageCopiesProps {
  onClose: () => void;
  /** In the editor: the copies themselves, to restore or open without leaving the work */
  onOpen?: (request: BrowserCopyRequest) => void;
}

/** "3 recent copies · 1 draft · 12 MiB / 100 MiB" with Turn off and clear */
const ManageCopies = ({ onClose, onOpen }: ManageCopiesProps): React.JSX.Element => {
  const { alert: tAlert, browser_copies: t } = useI18n();
  const { drafts, recents, retention, status } = useBrowserCopiesStore(
    useShallow(({ drafts, recents, retention, status }) => ({ drafts, recents, retention, status })),
  );
  const isOn = status === 'ready' && retention === 'keep';

  useEffect(() => {
    void ensureBrowserCopiesLoaded();
  }, []);

  const summary = [
    formatCount(recents.length, t.recent_count_one, t.recent_count_other),
    formatCount(drafts.length, t.draft_count_one, t.draft_count_other),
    sprintf(t.usage, { limit: formatMiB(MAX_TOTAL_BYTES), used: formatMiB(getUsage(drafts, recents)) }),
  ].join(' · ');

  const renderBody = () => {
    if (status === 'unavailable') return <p className={styles.summary}>{t.unavailable}</p>;

    if (status !== 'ready') return <p className={styles.summary}>{status === 'error' ? t.load_failed : t.loading}</p>;

    // with retention off, management is the opt-in explanation
    if (!isOn) return <RetentionChoice showSkip={retention === null} />;

    return (
      <>
        <p className={styles.summary} data-testid="copies-summary">
          {summary}
        </p>
        {onOpen && drafts.length + recents.length > 0 && <CopiesList onOpen={onOpen} />}
      </>
    );
  };

  return (
    <Modal
      centered
      footer={
        <>
          {isOn && (
            <Button danger onClick={() => confirmTurnOffAndClear()}>
              {t.turn_off_and_clear}
            </Button>
          )}
          <Button onClick={onClose}>{tAlert.close}</Button>
        </>
      }
      onCancel={onClose}
      open
      title={t.manage}
    >
      <div className={styles['manager-body']}>{renderBody()}</div>
    </Modal>
  );
};

export default ManageCopies;
