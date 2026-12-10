import React, { memo, useCallback, useRef } from 'react';

import { LeftOutlined } from '@ant-design/icons';
import { Alert, Button, Empty, Spin } from 'antd';
import { pick } from 'remeda';
import { match, P } from 'ts-pattern';
import { useShallow } from 'zustand/react/shallow';

import dialogCaller from '@core/app/actions/dialog-caller';
import { isMobile } from '@core/app/stores/screenStore';
import { getCurrentUser } from '@core/helpers/api/flux-id';
import useI18n from '@core/helpers/useI18n';

import { useAiGenerateStore } from '../useAiGenerateStore';

import HistoryCard from './HistoryCard';
import styles from './ImageHistory.module.scss';

interface ImageHistoryProps {
  /** Where focus goes after signing in from here on mobile, which has no History heading */
  onSignedIn?: () => void;
}

const ImageHistory = memo(({ onSignedIn }: ImageHistoryProps) => {
  const lang = useI18n();
  const t = lang.beambox.ai_generate;
  const { historyError, historyItems, historyLoading, importFromHistory, toggleHistory, user } = useAiGenerateStore(
    useShallow(pick(['historyError', 'historyItems', 'historyLoading', 'importFromHistory', 'toggleHistory', 'user'])),
  );

  const titleRef = useRef<HTMLSpanElement>(null);

  // Silent: no account dialog afterwards. History then loads through the store's setUser.
  const handleSignIn = useCallback(() => {
    dialogCaller.showLoginDialog(() => {
      if (!getCurrentUser()) return;

      // Wait for the signed-in view to render before moving focus
      requestAnimationFrame(() => {
        if (onSignedIn) onSignedIn();
        else titleRef.current?.focus();
      });
    }, true);
  }, [onSignedIn]);

  const content = match({ historyError, historyItems, historyLoading, user })
    .with({ user: P.nullish }, () => (
      <Empty description={t.history.login_required} image={Empty.PRESENTED_IMAGE_SIMPLE}>
        <Button onClick={handleSignIn}>{lang.flux_id_login.login}</Button>
      </Empty>
    ))
    .with({ historyItems: [], historyLoading: true }, () => (
      <Spin size="large" tip={t.loading.history}>
        <div className={styles.loading} />
      </Spin>
    ))
    .with({ historyError: P.string }, () => (
      <Alert closable description={historyError} message={t.history.error_message} showIcon type="error" />
    ))
    .with({ historyItems: [] }, () => (
      <Empty description={t.history.empty_description} image={Empty.PRESENTED_IMAGE_SIMPLE} />
    ))
    .otherwise(() => (
      <>
        <div className={styles.grid}>
          {historyItems.map((item) => (
            <HistoryCard item={item} key={item.uuid} onImport={importFromHistory} />
          ))}
        </div>
        <div className={styles['info-banner']}>{t.history.storage_notice}</div>
      </>
    ));

  return (
    <div className={styles.container}>
      {!isMobile() && (
        <div className={styles.header}>
          <Button icon={<LeftOutlined />} onClick={toggleHistory} shape="circle" type="text" />
          <span className={styles.title} ref={titleRef} tabIndex={-1}>
            {t.history.title}
          </span>
        </div>
      )}
      <div aria-live="polite" className={styles.content}>
        {content}
      </div>
    </div>
  );
});

export default ImageHistory;
