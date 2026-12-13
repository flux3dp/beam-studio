import React, { useLayoutEffect, useRef } from 'react';

import { Button, Spin } from 'antd';

import useI18n from '@core/helpers/useI18n';

import type { BeamySession } from '../useBeamyStore';
import { isBusy, useBeamyStore } from '../useBeamyStore';

import BeamyAvatar from './BeamyAvatar';
import styles from './Conversation.module.scss';
import Message from './Message';

const NO_MESSAGES: BeamySession['messages'] = [];
const NO_QUESTIONS: string[] = [];

/** Within this distance of the bottom the log keeps following a streaming answer */
const STICK_DISTANCE = 80;

interface ConversationProps {
  describedBy: string;
  machine: string;
  onAsk: (question: string) => void;
  online: boolean;
  session?: BeamySession;
}

const Conversation = ({ describedBy, machine, onAsk, online, session }: ConversationProps): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.beamy;
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const messages = session?.messages ?? NO_MESSAGES;
  const followUps = session?.followUps ?? NO_QUESTIONS;
  const isLoading = session?.history === 'loading';
  const busy = isBusy(session);
  const lastMessage = messages.at(-1);

  // A new question always brings the log to the bottom
  const messageCount = messages.length;

  useLayoutEffect(() => {
    stickRef.current = true;
  }, [messageCount, machine]);

  useLayoutEffect(() => {
    const element = scrollRef.current;

    if (element && stickRef.current) element.scrollTop = element.scrollHeight;
  }, [messages, followUps, isLoading]);

  const handleScroll = () => {
    const element = scrollRef.current;

    if (element) {
      stickRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < STICK_DISTANCE;
    }
  };

  const renderChips = (questions: string[], label: string) => (
    <ul aria-label={label} className={styles.chips}>
      {questions.map((question) => (
        <li key={question}>
          <button className={styles.chip} disabled={busy || !online} onClick={() => onAsk(question)} type="button">
            {question}
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className={styles.scroller} onScroll={handleScroll} ref={scrollRef}>
      <div
        aria-busy={busy || isLoading}
        aria-describedby={describedBy}
        aria-label={t.conversation}
        className={styles.column}
        role="log"
      >
        {isLoading && (
          <div className={styles.loading}>
            <Spin aria-hidden size="small" />
            <span>{t.connecting}</span>
          </div>
        )}
        {session?.history === 'failed' && (
          <div className={styles.welcome}>
            <h3 className={styles['welcome-title']}>{t.conversation}</h3>
            <p className={styles['welcome-text']}>{t.error_network}</p>
            <Button disabled={!online} onClick={() => useBeamyStore.getState().open(machine)}>
              {lang.alert.retry}
            </Button>
          </div>
        )}
        {session?.history === 'done' && messages.length === 0 && (
          <div className={styles.welcome}>
            <BeamyAvatar size="large" />
            <h3 className={styles['welcome-title']}>{t.greeting_title}</h3>
            <p className={styles['welcome-text']}>{t.greeting}</p>
            {renderChips([t.starter_focus, t.starter_material, t.starter_quality], t.starters)}
          </div>
        )}
        {messages.map((message) => (
          <Message key={message.key} machine={machine} message={message} retryDisabled={busy || !online} />
        ))}
        {lastMessage?.status === 'done' && followUps.length > 0 && (
          <div className={styles['follow-ups']}>{renderChips(followUps, t.follow_ups)}</div>
        )}
      </div>
    </div>
  );
};

export default Conversation;
