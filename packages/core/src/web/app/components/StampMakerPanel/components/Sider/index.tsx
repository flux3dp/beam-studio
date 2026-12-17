import React, { memo } from 'react';

import { ReloadOutlined, WarningOutlined } from '@ant-design/icons';
import { Button, ConfigProvider } from 'antd';

import ActionPanelIcons from '@core/app/icons/action-panel/ActionPanelIcons';
import BackButton from '@core/app/widgets/FullWindowPanel/BackButton';
import Footer from '@core/app/widgets/FullWindowPanel/Footer';
import Header from '@core/app/widgets/FullWindowPanel/Header';
import FullWindowPanelSider from '@core/app/widgets/FullWindowPanel/Sider';
import useI18n from '@core/helpers/useI18n';

import { useStampMakerPanelStore } from '../../store';

import Content from './Content';
import styles from './index.module.scss';
import type { ProofProps } from './Proof';

interface SiderProps extends ProofProps {
  busy?: boolean;
  disabled?: boolean;
  growth?: string;
  handleComplete: () => void;
  inkSize?: string;
  onClose: () => void;
  originalSize?: string;
  outputSize?: string;
  warning?: string;
}

function Sider({
  bitmap,
  busy,
  disabled,
  growth,
  handleComplete,
  inkSize,
  onClose,
  onView,
  originalSize,
  outputSize,
  warning,
}: SiderProps): React.JSX.Element {
  const {
    buttons,
    stamp_maker_panel: lang,
    support: { stamp_ui: t },
  } = useI18n();
  const restore = useStampMakerPanelStore((state) => state.restore);

  return (
    <ConfigProvider theme={{ components: { InputNumber: { controlWidth: 112 } } }}>
      <FullWindowPanelSider className={styles.sider}>
        <BackButton className={styles.back} onClose={onClose}>
          {buttons.back_to_beam_studio}
        </BackButton>
        <Header
          className={styles.header}
          icon={<ActionPanelIcons.Stamp className={styles.icon} />}
          title={lang.title}
        />
        <Content bitmap={bitmap} onView={onView} />
        <Footer className={styles.footer}>
          <dl className={styles.sizes}>
            <dt>{t.original}</dt>
            <dd>{originalSize || '—'}</dd>
            <dt>{t.ink_size}</dt>
            <dd>{inkSize || '—'}</dd>
            <dt>{t.output}</dt>
            <dd>{outputSize || '—'}</dd>
          </dl>
          {growth && <div className={styles.growth}>{growth}</div>}
          {warning && (
            <div className={styles.warning} role="alert">
              <WarningOutlined aria-hidden />
              {warning}
            </div>
          )}
          <div className={styles.actions}>
            <Button icon={<ReloadOutlined aria-hidden />} onClick={restore} type="text">
              {t.restore}
            </Button>
            <Button disabled={disabled || busy} loading={busy} onClick={handleComplete} type="primary">
              {t.apply}
            </Button>
          </div>
        </Footer>
      </FullWindowPanelSider>
    </ConfigProvider>
  );
}

export default memo(Sider);
