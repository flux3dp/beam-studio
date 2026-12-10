import React, { useId, useRef } from 'react';

import { CloseOutlined } from '@ant-design/icons';
import { Button, Drawer } from 'antd';

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import useI18n from '@core/helpers/useI18n';

import styles from './MobileBeamy.module.scss';

import Chat from '.';

/**
 * Beamy on phones: the resizable side drawer of the desktop layout does not fit, so the chat takes
 * the whole visible viewport (over the bottom tab bar) until it is closed.
 */
const MobileBeamy = (): React.JSX.Element => {
  const lang = useI18n();
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const close = () => useCanvasStore.getState().setDrawerMode('none');

  return (
    <Drawer
      afterOpenChange={(opened) => {
        if (opened) closeRef.current?.focus();
      }}
      aria-labelledby={titleId}
      closable={false}
      height="100%"
      onClose={close}
      open
      placement="bottom"
      rootClassName={styles.root}
      styles={{ body: { padding: 0 } }}
      title={
        <div className={styles.header}>
          <span className={styles.title} id={titleId}>
            {lang.beamy.ask}
          </span>
          <Button
            aria-label={lang.alert.close}
            className={styles.close}
            icon={<CloseOutlined />}
            onClick={close}
            ref={closeRef}
            type="text"
          />
        </div>
      }
    >
      <div className={styles.body}>
        <Chat />
      </div>
    </Drawer>
  );
};

export default MobileBeamy;
