import React, { useEffect, useRef, useState } from 'react';

import { FolderOpenOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useShallow } from 'zustand/react/shallow';

import { ensureBrowserCopiesLoaded, loadBrowserCopies } from '@core/helpers/browserCopies/service';
import { useBrowserCopiesStore } from '@core/helpers/browserCopies/store';
import type { RecentMeta } from '@core/helpers/browserCopies/types';
import useI18n from '@core/helpers/useI18n';

import styles from './BrowserCopies.module.scss';
import CopiesList from './CopiesList';
import openCopyInEditor from './openCopyInEditor';
import RetentionChoice from './RetentionChoice';
import { showManageCopies } from './showManageCopies';

// A copy may be the only surviving project. Keep history visibility separate from its payload.
const HISTORY_KEY = 'beam-studio-hidden-recent-copies';
const readHidden = (): Record<string, number> => {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '{}');

    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};

    return Object.fromEntries(Object.entries(stored).filter(([, time]) => Number.isFinite(time)));
  } catch {
    return {};
  }
};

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
  const [hidden, setHidden] = useState(readHidden);
  const visible = recents.filter(({ id, lastUsedAt }) => hidden[id] !== lastUsedAt);
  const onHide = (file: RecentMeta) => {
    const latest = { ...hidden, ...readHidden(), [file.id]: file.lastUsedAt };
    const next = Object.fromEntries(
      recents.filter(({ id, lastUsedAt }) => latest[id] === lastUsedAt).map(({ id, lastUsedAt }) => [id, lastUsedAt]),
    );

    setHidden(next);

    if (visible.length === 1 && !drafts.length) manageRef.current?.focus();

    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    } catch {
      // Storage can be restricted. Still honour removal for this view.
    }
  };
  const isOn = status === 'ready' && retention === 'keep';

  useEffect(() => {
    void ensureBrowserCopiesLoaded();

    const sync = (event: StorageEvent) => {
      if (!event.key || event.key === HISTORY_KEY) setHidden(readHidden());
    };

    window.addEventListener('storage', sync);

    return () => window.removeEventListener('storage', sync);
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

    if (drafts.length + visible.length === 0) return <p className={styles.message}>{t.empty}</p>;

    return <CopiesList history={{ onHide, visible }} onOpen={openCopyInEditor} />;
  };

  return (
    <div className={styles['welcome-panel']} data-testid="browser-recent-files">
      <div className={styles.title}>
        <span className={styles.label}>
          <FolderOpenOutlined /> {tWelcome.recent_files}
        </span>
        {isOn && (
          <Button
            onClick={() =>
              showManageCopies({
                onClosed: () => setTimeout(() => manageRef.current?.focus()),
                onWelcomeOpen: visible.length < recents.length ? openCopyInEditor : undefined,
              })
            }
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
