import React, { useEffect, useRef } from 'react';

import { FolderOpenOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useShallow } from 'zustand/react/shallow';

import { ensureBrowserCopiesLoaded, loadBrowserCopies } from '@core/helpers/browserCopies/service';
import { useBrowserCopiesStore } from '@core/helpers/browserCopies/store';
import useI18n from '@core/helpers/useI18n';

import styles from './BrowserCopies.module.scss';
import CopiesList from './CopiesList';
import openCopyInEditor from './openCopyInEditor';
import RetentionChoice from './RetentionChoice';
import { showManageCopies } from './showManageCopies';

/**
 * Welcome > Recent Files on the web: the drafts and recent copies kept in this browser. With
 * retention undecided or off it explains the choice instead (and lets it be changed).
 */
const RecentFilesPanel = (): React.JSX.Element => {
  const { browser_copies: t, welcome_page: tWelcome } = useI18n();
  const { drafts, recents, retention, status } = useBrowserCopiesStore(
    useShallow(({ drafts, recents, retention, status }) => ({ drafts, recents, retention, status })),
  );
  const manageRef = useRef<HTMLButtonElement>(null);
  const isOn = status === 'ready' && retention === 'keep';

  useEffect(() => {
    void ensureBrowserCopiesLoaded();
  }, []);

  const renderBody = () => {
    if (status === 'idle' || status === 'loading') return <p className={styles.message}>{t.loading}</p>;

    if (status === 'unavailable') return <p className={styles.message}>{t.unavailable}</p>;

    if (status === 'error') {
      return (
        <div>
          <p className={styles.message}>{t.load_failed}</p>
          <Button onClick={() => void loadBrowserCopies()}>{t.retry}</Button>
        </div>
      );
    }

    if (retention === null) return <RetentionChoice welcome />;

    if (retention === 'skip') {
      return (
        <>
          <p className={styles.message}>{t.off}</p>
          <RetentionChoice showSkip={false} welcome />
        </>
      );
    }

    if (drafts.length + recents.length === 0) return <p className={styles.message}>{t.empty}</p>;

    return <CopiesList onOpen={openCopyInEditor} />;
  };

  return (
    <div className={styles['welcome-panel']} data-testid="browser-recent-files">
      <div className={styles.title}>
        <span className={styles.label}>
          <FolderOpenOutlined /> {tWelcome.recent_files}
        </span>
        {isOn && (
          <Button
            onClick={() => showManageCopies({ onClosed: () => setTimeout(() => manageRef.current?.focus()) })}
            ref={manageRef}
          >
            {t.manage}
          </Button>
        )}
      </div>
      {renderBody()}
    </div>
  );
};

export default RecentFilesPanel;
