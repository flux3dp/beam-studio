import React from 'react';

import { ClockCircleOutlined, CloseOutlined } from '@ant-design/icons';
import { Button, Tooltip } from 'antd';
import classNames from 'classnames';

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import useI18n from '@core/helpers/useI18n';

import styles from '../index.module.scss';
import { useAiGenerateStore } from '../useAiGenerateStore';

import ResetFormButton from './ResetFormButton';

const Header = () => {
  const lang = useI18n();
  const t = lang.beambox.ai_generate;
  const { showHistory, toggleHistory } = useAiGenerateStore();
  const { setDrawerMode } = useCanvasStore();

  return (
    <div className={styles.header}>
      <h2 className={styles.title}>{t.header.title}</h2>
      <div className={styles.actions}>
        <Tooltip title={t.header.history_tooltip}>
          <Button
            aria-label={t.header.history_tooltip}
            aria-pressed={showHistory}
            className={classNames(styles['icon-button'], { [styles.active]: showHistory })}
            icon={<ClockCircleOutlined />}
            onClick={toggleHistory}
            shape="circle"
            type="text"
          />
        </Tooltip>
        <ResetFormButton className={styles['text-button']} />
        <Button
          aria-label={lang.topbar.menu.close_panel}
          className={styles['icon-button']}
          icon={<CloseOutlined />}
          onClick={() => setDrawerMode('none')}
          shape="circle"
          type="text"
        />
      </div>
    </div>
  );
};

export default Header;
