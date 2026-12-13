import React, { memo, useEffect, useState } from 'react';

import {
  CheckOutlined,
  CopyOutlined,
  DislikeFilled,
  DislikeOutlined,
  ExportOutlined,
  LikeFilled,
  LikeOutlined,
} from '@ant-design/icons';
import { Button, Tooltip } from 'antd';
import classNames from 'classnames';

import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import type { BeamyRating } from '../api/difyClient';
import type { BeamyMessage } from '../useBeamyStore';
import { useBeamyStore } from '../useBeamyStore';
import Markdown from '../utils/markdown';

import BeamyAvatar from './BeamyAvatar';
import styles from './Conversation.module.scss';

const COPIED_MS = 1500;

interface MessageProps {
  machine: string;
  message: BeamyMessage;
  retryDisabled: boolean;
}

const Message = ({ machine, message, retryDisabled }: MessageProps): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.beamy;
  const [copied, setCopied] = useState(false);
  const { answer, error, feedback, key, query, status } = message;
  const isWaiting = status === 'pending';
  const isStreaming = status === 'streaming';

  useEffect(() => {
    if (!copied) return undefined;

    const timer = setTimeout(() => setCopied(false), COPIED_MS);

    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(answer);
      setCopied(true);
    } catch (copyError) {
      console.warn('Beamy: could not copy the answer', copyError);
    }
  };

  const rate = (rating: BeamyRating) =>
    useBeamyStore.getState().rate(machine, key, feedback === rating ? null : rating);

  return (
    <div className={styles.turn}>
      <div className={styles.question}>
        <span className={styles['sr-only']}>{t.you}</span>
        <div className={styles.bubble}>{query}</div>
      </div>
      <div aria-busy={isWaiting || isStreaming} className={styles.answer}>
        <BeamyAvatar />
        <div className={styles['answer-body']}>
          <span className={styles['sr-only']}>Beamy</span>
          {isWaiting && (
            <div className={styles.thinking}>
              <span aria-hidden className={styles.dots}>
                <i />
                <i />
                <i />
              </span>
              <span className={styles['sr-only']}>{t.thinking}</span>
            </div>
          )}
          {!!answer && <Markdown className={styles.markdown} text={answer} />}
          {status === 'stopped' && <div className={styles.note}>{t.answer_stopped}</div>}
          {status === 'error' && (
            <div className={styles.error}>
              <p>{error === 'network' ? t.error_network : t.error_unavailable}</p>
              <div className={styles['error-actions']}>
                <Button
                  disabled={retryDisabled}
                  onClick={() => useBeamyStore.getState().retry(machine, key)}
                  size="small"
                >
                  {lang.alert.retry}
                </Button>
                <Button
                  icon={<ExportOutlined aria-hidden />}
                  iconPosition="end"
                  onClick={() => browser.open(lang.topbar.menu.link.help_center)}
                  size="small"
                  type="link"
                >
                  {lang.welcome_page.help_center.visit_help_center}
                </Button>
              </div>
            </div>
          )}
          {(status === 'done' || (status === 'stopped' && !!answer)) && (
            <div className={styles.actions}>
              <Tooltip title={copied ? t.copied : t.copy}>
                <Button
                  aria-label={copied ? t.copied : t.copy}
                  className={classNames(styles.action, { [styles.active]: copied })}
                  icon={copied ? <CheckOutlined /> : <CopyOutlined />}
                  onClick={copy}
                  size="small"
                  type="text"
                />
              </Tooltip>
              {status === 'done' && !!message.id && (
                <>
                  <Tooltip title={t.helpful}>
                    <Button
                      aria-label={t.helpful}
                      aria-pressed={feedback === 'like'}
                      className={classNames(styles.action, { [styles.active]: feedback === 'like' })}
                      icon={feedback === 'like' ? <LikeFilled /> : <LikeOutlined />}
                      onClick={() => rate('like')}
                      size="small"
                      type="text"
                    />
                  </Tooltip>
                  <Tooltip title={t.not_helpful}>
                    <Button
                      aria-label={t.not_helpful}
                      aria-pressed={feedback === 'dislike'}
                      className={classNames(styles.action, { [styles.active]: feedback === 'dislike' })}
                      icon={feedback === 'dislike' ? <DislikeFilled /> : <DislikeOutlined />}
                      onClick={() => rate('dislike')}
                      size="small"
                      type="text"
                    />
                  </Tooltip>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default memo(Message);
