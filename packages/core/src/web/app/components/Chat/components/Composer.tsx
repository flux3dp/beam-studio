import React, { useState } from 'react';

import { ArrowUpOutlined } from '@ant-design/icons';
import { Button, Input, Tooltip } from 'antd';
import classNames from 'classnames';

import useI18n from '@core/helpers/useI18n';

import styles from './Composer.module.scss';

interface ComposerProps {
  busy: boolean;
  disabled: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
}

/** Enter sends, Shift+Enter breaks the line; an IME composition (Zhuyin, Pinyin, Kana…) is never sent half-typed */
const isSendKey = (event: React.KeyboardEvent<HTMLTextAreaElement>): boolean =>
  event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229;

const Composer = ({ busy, disabled, onSend, onStop }: ComposerProps): React.JSX.Element => {
  const t = useI18n().beamy;
  const [text, setText] = useState('');
  const canSend = !disabled && !busy && !!text.trim();

  const send = () => {
    if (!canSend) return;

    onSend(text);
    setText('');
  };

  return (
    <div className={classNames(styles.composer, { [styles.disabled]: disabled })}>
      <Input.TextArea
        aria-label={t.input_placeholder}
        autoSize={{ maxRows: 6, minRows: 1 }}
        className={styles.input}
        disabled={disabled}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (!isSendKey(event)) return;

          event.preventDefault();
          send();
        }}
        placeholder={t.input_placeholder}
        value={text}
        variant="borderless"
      />
      {busy ? (
        <Tooltip title={t.stop}>
          <Button
            aria-label={t.stop}
            className={classNames(styles.button, styles.stop)}
            icon={<span aria-hidden className={styles['stop-icon']} />}
            onClick={onStop}
            shape="circle"
          />
        </Tooltip>
      ) : (
        <Tooltip title={t.send}>
          <Button
            aria-label={t.send}
            className={styles.button}
            disabled={!canSend}
            icon={<ArrowUpOutlined />}
            onClick={send}
            shape="circle"
            type="primary"
          />
        </Tooltip>
      )}
    </div>
  );
};

export default Composer;
