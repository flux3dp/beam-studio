import React, { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { ExportOutlined } from '@ant-design/icons';
import { Button, Spin } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { match, P } from 'ts-pattern';

import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { isAtPage } from '@core/helpers/hashHelper';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import styles from './index.module.scss';

const SLOW_LOAD_MS = 10000;

// connecting: first load of the current attempt is pending; slow: still pending after SLOW_LOAD_MS;
// offline: offline before the frame has loaded; loaded: the current attempt has loaded
type Phase = 'connecting' | 'loaded' | 'offline' | 'slow';

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

const UnmemorizedChat = () => {
  const lang = useI18n();
  const { alert: tAlert, beamy: t } = lang;
  const workarea = useWorkarea();
  // Bot id and the machine family it answers for; label is null for the universal bot
  const { botId, label } = match<WorkAreaModel, { botId: string; label: null | string }>(workarea)
    .with('fbm1', () => ({ botId: 'bPvkL6zLs0RnJUm9', label: getWorkarea('fbm1').label })) // beamo
    .with(P.union('fbb1b', 'fbb1p'), () => ({
      botId: 'N05117vn4lNB5WJk',
      label: `${getWorkarea('fbb1b').label} / ${getWorkarea('fbb1p').label}`,
    })) // Beambox, Beambox Pro
    .with('fbb2', () => ({ botId: 'MmX2ialzth55uAjH', label: getWorkarea('fbb2').label })) // Beambox II
    .with('fhexa1', () => ({ botId: '18ssC0u14uPrRxHJ', label: getWorkarea('fhexa1').label })) // HEXA
    .with('fpm1', () => ({ botId: 'FtMMdyuoqCoKlnw1', label: getWorkarea('fpm1').label })) // Promark
    .with('ado1', () => ({ botId: 'bG66TKuYtJ52GLGP', label: getWorkarea('ado1').label })) // Ador
    .with('fhx2rf', () => ({ botId: '2yqEuvNfpGCz0RcH', label: getWorkarea('fhx2rf').label })) // HEXA RF
    .with('fbm2', () => ({ botId: 'zvqEXpnWDXEBR4wr', label: getWorkarea('fbm2').label })) // Beamo II
    .otherwise(() => ({ botId: 'bNnVJgi3N9b7X4KV', label: null })); // Universal
  const url = `https://udify.app/chatbot/${botId}`;
  const scopeId = useId();
  const inWelcomePage = useMemo(() => isAtPage('welcome'), []);

  // Each attempt is a fresh navigation of the frame (used as the iframe key)
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<Phase>(() => (isOffline() ? 'offline' : 'connecting'));
  const [online, setOnline] = useState(() => !isOffline());
  const attemptRef = useRef(attempt);
  const phaseRef = useRef(phase);
  const statusRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const focusFrameOnLoadRef = useRef(false);
  const focusStatusRef = useRef(false);

  attemptRef.current = attempt;
  phaseRef.current = phase;

  const startAttempt = useCallback(() => {
    setAttempt((prev) => prev + 1);
    setPhase(isOffline() ? 'offline' : 'connecting');
  }, []);

  // A different bot starts its own loading cycle
  const prevUrlRef = useRef(url);

  useEffect(() => {
    if (prevUrlRef.current === url) return;

    prevUrlRef.current = url;
    startAttempt();
  }, [url, startAttempt]);

  useEffect(() => {
    if (phase !== 'connecting') return undefined;

    const timer = setTimeout(() => setPhase((prev) => (prev === 'connecting' ? 'slow' : prev)), SLOW_LOAD_MS);

    return () => clearTimeout(timer);
  }, [phase, attempt]);

  useEffect(() => {
    const handleOnline = () => {
      setOnline(true);

      // Only a frame that never loaded is navigated again; an established chat is kept as is
      if (phaseRef.current === 'offline') startAttempt();
    };
    const handleOffline = () => {
      setOnline(false);
      setPhase((prev) => (prev === 'loaded' ? prev : 'offline'));
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [startAttempt]);

  const handleLoad = (loadedAttempt: number) => {
    // Ignore loads of an abandoned attempt, and the browser error page of an attempt that went offline
    if (loadedAttempt !== attemptRef.current || phaseRef.current === 'offline') return;

    focusFrameOnLoadRef.current = !!statusRef.current && document.activeElement === statusRef.current;
    setPhase('loaded');
  };

  const handleRetry = (e: React.MouseEvent<HTMLElement>) => {
    focusStatusRef.current = document.activeElement === e.currentTarget;
    startAttempt();
  };

  useLayoutEffect(() => {
    if (focusStatusRef.current) {
      focusStatusRef.current = false;
      // The focused Retry button is gone; keep focus on the panel status while waiting
      statusRef.current?.focus();
    }

    if (phase === 'loaded' && focusFrameOnLoadRef.current) {
      focusFrameOnLoadRef.current = false;
      iframeRef.current?.focus();
    }
  }, [phase, attempt]);

  const isPending = phase !== 'loaded';
  const statusText = match(phase)
    .with('connecting', () => t.connecting)
    .with('slow', () => tAlert.taking_longer_than_usual)
    .with('offline', () => t.offline)
    .with('loaded', () => (online ? '' : t.offline))
    .exhaustive();

  return (
    <div className={classNames(styles['chat-container'], { [styles['welcome-page']]: inWelcomePage })}>
      <div className={styles['model-row']} id={scopeId}>
        {label ? sprintf(t.help_for_model, label) : t.general_help}
      </div>
      <div className={styles['chat-viewport']}>
        <iframe
          aria-describedby={scopeId}
          className={styles['chat-iframe']}
          id="beamy-chat"
          key={attempt}
          onLoad={() => handleLoad(attempt)}
          ref={iframeRef}
          src={url}
          tabIndex={isPending ? -1 : undefined}
          title={t.frame_title}
        />
        <div
          className={classNames(styles['status-layer'], {
            [styles.overlay]: isPending,
            [styles['offline-row']]: !isPending && !online,
          })}
        >
          {(phase === 'connecting' || phase === 'slow') && (
            <Spin aria-hidden className={styles.spinner} data-testid="beamy-spinner" />
          )}
          <div className={styles['status-text']} ref={statusRef} role="status" tabIndex={-1}>
            {statusText}
          </div>
          {phase === 'slow' && (
            <div className={styles.actions}>
              <Button onClick={handleRetry}>{tAlert.retry}</Button>
              <Button
                icon={<ExportOutlined aria-hidden />}
                iconPosition="end"
                onClick={() => browser.open(lang.topbar.menu.link.help_center)}
                type="link"
              >
                {lang.welcome_page.help_center.visit_help_center}
              </Button>
            </div>
          )}
        </div>
      </div>
      <div className={styles['floating-area']}>
        <p className={styles['chat-disclaimer']}>{t.disclaimer}</p>
      </div>
    </div>
  );
};

const Chat = memo(UnmemorizedChat, () => true);

export default Chat;
