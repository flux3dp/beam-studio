import React, { memo, useEffect, useId, useMemo, useState } from 'react';

import { FormOutlined } from '@ant-design/icons';
import { Button, Tooltip } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import { isAtPage } from '@core/helpers/hashHelper';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import useI18n from '@core/helpers/useI18n';

import { getBeamyMachine } from './bots';
import Composer from './components/Composer';
import Conversation from './components/Conversation';
import styles from './index.module.scss';
import { isBusy, isOffline, useBeamyStore } from './useBeamyStore';

const UnmemorizedChat = () => {
  const t = useI18n().beamy;
  const workarea = useWorkarea();
  const { label, machine } = useMemo(() => getBeamyMachine(workarea), [workarea]);
  const session = useBeamyStore((state) => state.sessions[machine]);
  const scopeId = useId();
  const inWelcomePage = useMemo(() => isAtPage('welcome'), []);
  const [online, setOnline] = useState(() => !isOffline());
  const busy = isBusy(session);
  const hasMessages = !!session?.messages.length;

  // Each machine family has its own conversation: Dify keeps a conversation's machine input
  useEffect(() => {
    if (online || !useBeamyStore.getState().sessions[machine]) useBeamyStore.getState().open(machine);
  }, [machine, online]);

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const send = (text: string) => useBeamyStore.getState().send(machine, text);

  return (
    <div
      className={classNames(styles.chat, { [styles['welcome-page']]: inWelcomePage })}
      // The editor listens for shortcuts and copy on the whole document. Inside Beamy, keys and copy
      // belong to the chat (the iframe used to isolate them): typing "v" on a focused button must not
      // switch tools, and copying an answer must not copy the selected shapes.
      onCopy={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <div className={styles['model-row']}>
        <span className={styles.scope} id={scopeId}>
          {label ? sprintf(t.help_for_model, label) : t.general_help}
        </span>
        <Tooltip title={t.new_chat}>
          <Button
            aria-label={t.new_chat}
            className={styles['new-chat']}
            disabled={!hasMessages && !session?.conversationId}
            icon={<FormOutlined />}
            onClick={() => useBeamyStore.getState().newChat(machine)}
            size="small"
            type="text"
          />
        </Tooltip>
      </div>
      <Conversation describedBy={scopeId} machine={machine} onAsk={send} online={online} session={session} />
      <div className={styles.footer}>
        <div className={styles.column}>
          {/* Always rendered so the notice is announced when it appears */}
          <div className={styles.offline} role="status">
            {online ? '' : t.offline}
          </div>
          <Composer
            busy={busy}
            disabled={!online || session?.history !== 'done'}
            onSend={send}
            onStop={() => useBeamyStore.getState().stop(machine)}
          />
          <p className={styles.disclaimer}>{t.disclaimer}</p>
        </div>
      </div>
    </div>
  );
};

const Chat = memo(UnmemorizedChat, () => true);

export default Chat;
