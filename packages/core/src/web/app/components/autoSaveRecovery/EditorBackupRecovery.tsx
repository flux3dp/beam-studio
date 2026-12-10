import React, { useEffect, useId, useMemo, useRef, useState } from 'react';

import { Button } from 'antd';
import classNames from 'classnames';

import tabController from '@core/app/actions/tabController';
import styles from '@core/app/components/browserCopies/BrowserCopies.module.scss';
import RecoverySuggestion from '@core/app/components/browserCopies/RecoverySuggestion';
import { formatTimeForCopies } from '@core/app/components/browserCopies/utils/copyLabels';
import { buildTimeLabels } from '@core/app/components/browserCopies/utils/formatCopyTime';
import { useStorageStore } from '@core/app/stores/storageStore';
import {
  claimRecoveryNotice,
  discardBackup,
  getBackupId,
  listRecoverableBackups,
  PENDING_BACKUPS_STORAGE_KEY,
} from '@core/helpers/autoSaveRecovery/pendingBackups';
import { restoreBackup } from '@core/helpers/autoSaveRecovery/restoreBackup';
import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';
import type { Tab } from '@core/interfaces/Tab';

/**
 * The desktop app's recovery notice, in the place and the look of the web's draft recovery offer
 * (components/browserCopies): the auto-save backups of documents that were never closed normally in
 * an earlier run — after a crash, a power cut or a force quit — each with Restore and Discard.
 *
 * Only the first editor tab the user opens in a run shows it (`claimRecoveryNotice`); it stays in
 * that tab until every backup has been answered. One backup reads like the web offer; several are
 * listed under one heading, like the web's list of drafts.
 */
const EditorBackupRecoveryContent = (): React.ReactNode => {
  const { browser_copies: t, topbar } = useI18n();
  const record = useStorageStore((state) => state[PENDING_BACKUPS_STORAGE_KEY]);
  const [isHolder, setIsHolder] = useState(false);
  const titleId = useId();
  const rowIdPrefix = useId();
  const noticeRef = useRef<HTMLDivElement>(null);
  const shouldMoveFocus = useRef(false);

  useEffect(() => {
    // A preloaded tab builds its editor before the user opens it. It asks for the notice once it is
    // one of the window's tabs: the notice belongs to the first editor the user sees.
    let hasAsked = false;
    const askOnceOpened = (tabs: null | Tab[]) => {
      if (hasAsked || !tabs?.some(({ id }) => id === tabController.getCurrentId())) return;

      hasAsked = true;
      tabController.offTabsUpdated(askOnceOpened);
      setIsHolder(claimRecoveryNotice());
    };

    tabController.onTabsUpdated(askOnceOpened);
    askOnceOpened(tabController.getAllTabs());

    return () => tabController.offTabsUpdated(askOnceOpened);
  }, []);

  const rows = useMemo(
    () =>
      (isHolder ? listRecoverableBackups(record) : []).map((backup) => ({
        backup,
        id: getBackupId(backup),
        name: backup.name || topbar.untitled,
        time: backup.writtenAt,
      })),
    [isHolder, record, topbar.untitled],
  );
  const labels = useMemo(() => buildTimeLabels(rows, formatTimeForCopies), [rows]);

  // a discarded row takes the focused button with it: the focus goes to the first backup still listed
  useEffect(() => {
    if (!shouldMoveFocus.current) return;

    shouldMoveFocus.current = false;
    noticeRef.current?.querySelector<HTMLElement>('button')?.focus();
  }, [rows]);

  if (rows.length === 0) return null;

  const [first] = rows;

  return (
    <div className={styles.editor} data-testid="editor-backup-recovery" ref={noticeRef}>
      {rows.length === 1 ? (
        <RecoverySuggestion
          draft={{ name: first.backup.name, updatedAt: first.time, workarea: null }}
          onDiscard={() => discardBackup(first.backup)}
          onRestore={() => void restoreBackup(first.backup)}
        />
      ) : (
        <section
          aria-labelledby={titleId}
          className={classNames(styles.region, styles.recovery, styles['backup-list'])}
          data-testid="backup-recovery-list"
        >
          <h3 className={styles.heading} id={titleId}>
            {t.recover_title}
          </h3>
          <div className={styles.group}>
            <ul className={styles.rows}>
              {rows.map(({ backup, id, name }, index) => {
                const nameId = `${rowIdPrefix}-${index}`;

                return (
                  <li className={styles.row} data-testid="backup-row" key={id}>
                    <span className={styles.info} id={nameId}>
                      <span className={styles.name}>{name}</span>
                      <span className={styles.meta}>{labels.get(id)}</span>
                    </span>
                    <span className={styles.actions}>
                      <Button aria-describedby={nameId} onClick={() => void restoreBackup(backup)} type="primary">
                        {t.restore}
                      </Button>
                      <Button
                        aria-describedby={nameId}
                        onClick={() => {
                          shouldMoveFocus.current = true;
                          discardBackup(backup);
                        }}
                      >
                        {t.discard}
                      </Button>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
};

/** Desktop only: the web recovers its drafts through `EditorBrowserCopies` */
const EditorBackupRecovery = (): React.ReactNode => (isWeb() ? null : <EditorBackupRecoveryContent />);

export default EditorBackupRecovery;
